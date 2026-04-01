import { Router, type IRouter, type Request, type Response } from "express";
import { randomUUID } from "crypto";
import { db, assetsTable, collectionsTable, aiUsageLogsTable } from "@workspace/db";
import {
  CreateAssetBody,
  UpdateAssetBody,
  ListAssetsQueryParams,
  CreateCollectionBody,
} from "@workspace/api-zod";
import { eq, and, or, sql } from "drizzle-orm";
import { ObjectStorageService } from "../lib/objectStorage";

const router: IRouter = Router();

function requireAuth(req: Request, res: Response): boolean {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  return true;
}

async function checkSubscription(userId: string): Promise<boolean> {
  try {
    // 1. Check active subscriptions via customer email
    const subResult = await db.execute(sql`
      SELECT s.id FROM stripe.subscriptions s
      JOIN stripe.customers c ON c.id = s.customer
      WHERE c.email = (SELECT email FROM users WHERE id = ${userId})
      AND s.status IN ('active', 'trialing')
      LIMIT 1
    `);
    if ((subResult.rows?.length ?? 0) > 0) return true;

    // 2. Check payment intents by userId in metadata (works for guest checkouts)
    const piResult = await db.execute(sql`
      SELECT id FROM stripe.payment_intents
      WHERE status = 'succeeded'
      AND metadata->>'userId' = ${userId}
      LIMIT 1
    `);
    if ((piResult.rows?.length ?? 0) > 0) return true;

    // 3. Fallback: check checkout_sessions by customer_email
    const csResult = await db.execute(sql`
      SELECT id FROM stripe.checkout_sessions
      WHERE customer_email = (SELECT email FROM users WHERE id = ${userId})
      AND payment_status = 'paid'
      LIMIT 1
    `);
    if ((csResult.rows?.length ?? 0) > 0) return true;
  } catch {
    // DB sync tables unavailable — fall through to direct Stripe API check
  }

  // 4. Direct Stripe API fallback — used when DB sync tables are unavailable (e.g. fresh production deploy)
  try {
    const { getUncachableStripeClient } = await import("../stripeClient.js");
    const { db: dbConn, usersTable } = await import("@workspace/db");
    const { eq: eqOp } = await import("drizzle-orm");
    const stripe = await getUncachableStripeClient();

    // Search payment intents by userId metadata
    const piSearch = await stripe.paymentIntents.search({
      query: `metadata['userId']:'${userId}' AND status:'succeeded'`,
      limit: 1,
    });
    if (piSearch.data.length > 0) return true;

    // Check active subscriptions via customer email
    const [user] = await dbConn.select().from(usersTable).where(eqOp(usersTable.id, userId));
    if (user?.email) {
      const customers = await stripe.customers.list({ email: user.email, limit: 1 });
      if (customers.data.length > 0) {
        const subs = await stripe.subscriptions.list({
          customer: customers.data[0].id,
          status: "active",
          limit: 1,
        });
        if (subs.data.length > 0) return true;
      }
    }
  } catch {
    // Stripe API fallback failed
  }

  return false;
}

router.get("/assets", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  const queryParsed = ListAssetsQueryParams.safeParse(req.query);
  const search = queryParsed.success ? queryParsed.data.search : undefined;
  const collectionId = queryParsed.success ? queryParsed.data.collectionId : undefined;

  try {
    let query = db
      .select()
      .from(assetsTable)
      .where(eq(assetsTable.userId, userId))
      .$dynamic();

    if (collectionId) {
      query = query.where(
        and(eq(assetsTable.userId, userId), eq(assetsTable.collectionId, collectionId))
      );
    }

    let assets = await query;

    if (search && search.trim()) {
      const lower = search.toLowerCase();
      assets = assets.filter((a) => {
        const inAiTags = (a.aiTags as string[]).some((t) =>
          t.toLowerCase().includes(lower)
        );
        const inUserTags = (a.userTags as string[]).some((t) =>
          t.toLowerCase().includes(lower)
        );
        return inAiTags || inUserTags;
      });
    }

    assets.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({
      assets: assets.map((a) => ({
        ...a,
        aiTags: (a.aiTags as string[]) ?? [],
        userTags: (a.userTags as string[]) ?? [],
        createdAt: a.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    req.log.error({ err: error }, "Error listing assets");
    res.status(500).json({ error: "Failed to list assets" });
  }
});

router.post("/assets", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  const parsed = CreateAssetBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const hasSub = await checkSubscription(userId);
  if (!hasSub) {
    res.status(402).json({ error: "Active subscription required" });
    return;
  }

  try {
    const id = randomUUID();
    const [asset] = await db
      .insert(assetsTable)
      .values({
        id,
        userId,
        objectPath: parsed.data.objectPath,
        filename: parsed.data.filename,
        contentType: parsed.data.contentType,
        sizeBytes: parsed.data.sizeBytes,
        collectionId: parsed.data.collectionId ?? null,
        aiTags: [],
        userTags: [],
        aiTagsStatus: "pending",
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    res.status(201).json({
      ...asset,
      aiTags: (asset.aiTags as string[]) ?? [],
      userTags: (asset.userTags as string[]) ?? [],
      createdAt: asset.createdAt.toISOString(),
    });

    scheduleAiTagging(id, userId, asset.objectPath).catch((err) =>
      req.log.error({ err }, "AI tagging failed for asset " + id)
    );
  } catch (error) {
    req.log.error({ err: error }, "Error creating asset");
    res.status(500).json({ error: "Failed to create asset" });
  }
});

router.get("/assets/:id", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  try {
    const [asset] = await db
      .select()
      .from(assetsTable)
      .where(and(eq(assetsTable.id, req.params.id), eq(assetsTable.userId, userId)));

    if (!asset) {
      res.status(404).json({ error: "Asset not found" });
      return;
    }

    res.json({
      ...asset,
      aiTags: (asset.aiTags as string[]) ?? [],
      userTags: (asset.userTags as string[]) ?? [],
      createdAt: asset.createdAt.toISOString(),
    });
  } catch (error) {
    req.log.error({ err: error }, "Error getting asset");
    res.status(500).json({ error: "Failed to get asset" });
  }
});

router.patch("/assets/:id", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  const parsed = UpdateAssetBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  try {
    const updates: Partial<typeof assetsTable.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (parsed.data.userTags !== undefined) {
      updates.userTags = parsed.data.userTags;
    }
    if ("collectionId" in parsed.data) {
      updates.collectionId = parsed.data.collectionId ?? null;
    }

    const [asset] = await db
      .update(assetsTable)
      .set(updates)
      .where(and(eq(assetsTable.id, req.params.id), eq(assetsTable.userId, userId)))
      .returning();

    if (!asset) {
      res.status(404).json({ error: "Asset not found" });
      return;
    }

    res.json({
      ...asset,
      aiTags: (asset.aiTags as string[]) ?? [],
      userTags: (asset.userTags as string[]) ?? [],
      createdAt: asset.createdAt.toISOString(),
    });
  } catch (error) {
    req.log.error({ err: error }, "Error updating asset");
    res.status(500).json({ error: "Failed to update asset" });
  }
});

router.delete("/assets/:id", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  try {
    const result = await db
      .delete(assetsTable)
      .where(and(eq(assetsTable.id, req.params.id), eq(assetsTable.userId, userId)))
      .returning();

    if (!result.length) {
      res.status(404).json({ error: "Asset not found" });
      return;
    }

    res.status(204).send();
  } catch (error) {
    req.log.error({ err: error }, "Error deleting asset");
    res.status(500).json({ error: "Failed to delete asset" });
  }
});

router.get("/collections", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  try {
    const collections = await db
      .select()
      .from(collectionsTable)
      .where(eq(collectionsTable.userId, userId));

    res.json({
      collections: collections.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    req.log.error({ err: error }, "Error listing collections");
    res.status(500).json({ error: "Failed to list collections" });
  }
});

router.post("/collections", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  const parsed = CreateCollectionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  try {
    const [collection] = await db
      .insert(collectionsTable)
      .values({
        id: randomUUID(),
        userId,
        name: parsed.data.name,
        createdAt: new Date(),
      })
      .returning();

    res.status(201).json({
      ...collection,
      createdAt: collection.createdAt.toISOString(),
    });
  } catch (error) {
    req.log.error({ err: error }, "Error creating collection");
    res.status(500).json({ error: "Failed to create collection" });
  }
});

router.patch("/collections/:id", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  const parsed = CreateCollectionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  try {
    const [collection] = await db
      .update(collectionsTable)
      .set({ name: parsed.data.name })
      .where(and(eq(collectionsTable.id, req.params.id), eq(collectionsTable.userId, userId)))
      .returning();

    if (!collection) {
      res.status(404).json({ error: "Collection not found" });
      return;
    }

    res.json({
      ...collection,
      createdAt: collection.createdAt.toISOString(),
    });
  } catch (error) {
    req.log.error({ err: error }, "Error updating collection");
    res.status(500).json({ error: "Failed to update collection" });
  }
});

router.delete("/collections/:id", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  try {
    await db
      .update(assetsTable)
      .set({ collectionId: null })
      .where(and(eq(assetsTable.collectionId, req.params.id), eq(assetsTable.userId, userId)));

    const result = await db
      .delete(collectionsTable)
      .where(and(eq(collectionsTable.id, req.params.id), eq(collectionsTable.userId, userId)))
      .returning();

    if (!result.length) {
      res.status(404).json({ error: "Collection not found" });
      return;
    }

    res.status(204).send();
  } catch (error) {
    req.log.error({ err: error }, "Error deleting collection");
    res.status(500).json({ error: "Failed to delete collection" });
  }
});

async function scheduleAiTagging(assetId: string, userId: string, objectPath: string) {
  await db
    .update(assetsTable)
    .set({ aiTagsStatus: "processing" })
    .where(eq(assetsTable.id, assetId));

  try {
    const { openai } = await import("@workspace/integrations-openai-ai-server");

    // Download image from object storage and encode as base64 so OpenAI can see it
    const storage = new ObjectStorageService();
    const file = await storage.getObjectEntityFile(objectPath);
    const [imageBuffer] = await file.download();
    const [metadata] = await file.getMetadata();
    const contentType = (metadata.contentType as string) || "image/jpeg";
    const base64 = imageBuffer.toString("base64");
    const dataUrl = `data:${contentType};base64,${base64}`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_tokens: 512,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Analyze this image and return a JSON array of descriptive tags.
Tags should include: subjects, colors, mood, style, objects, setting, and any other relevant descriptors.
Return ONLY a JSON array of strings, no other text. Example: ["sunset","orange","beach","peaceful","nature"]`,
            },
            {
              type: "image_url",
              image_url: { url: dataUrl, detail: "low" },
            },
          ],
        },
      ],
    });

    const inputTokens = response.usage?.prompt_tokens ?? 0;
    const outputTokens = response.usage?.completion_tokens ?? 0;
    const costCents = Math.round(
      (inputTokens * 0.15 + outputTokens * 0.60) / 1_000_000 * 100
    );

    const content = response.choices[0]?.message?.content ?? "[]";
    let tags: string[] = [];
    try {
      const cleaned = content.trim().replace(/^```json\s*/, "").replace(/```\s*$/, "");
      tags = JSON.parse(cleaned);
      if (!Array.isArray(tags)) tags = [];
    } catch {
      tags = [];
    }

    await db.update(assetsTable)
      .set({ aiTags: tags, aiTagsStatus: "done" })
      .where(eq(assetsTable.id, assetId));

    try {
      await db.insert(aiUsageLogsTable).values({
        id: randomUUID(),
        userId,
        assetId,
        model: "gpt-4o-mini",
        operation: "image_tagging",
        inputTokens,
        outputTokens,
        estimatedCostUsdCents: costCents,
        status: "success",
      });
    } catch (logErr) {
      console.error("[ai-usage] Failed to write success log:", logErr);
    }
  } catch (err) {
    await db.update(assetsTable)
      .set({ aiTagsStatus: "failed" })
      .where(eq(assetsTable.id, assetId));

    try {
      await db.insert(aiUsageLogsTable).values({
        id: randomUUID(),
        userId,
        assetId,
        model: "gpt-4o-mini",
        operation: "image_tagging",
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsdCents: 0,
        status: "failed",
      });
    } catch (logErr) {
      console.error("[ai-usage] Failed to write failure log:", logErr);
    }

    throw err;
  }
}

async function retryAiTaggingForFailed() {
  const failed = await db
    .select()
    .from(assetsTable)
    .where(eq(assetsTable.aiTagsStatus, "failed"))
    .limit(10);

  for (const asset of failed) {
    scheduleAiTagging(asset.id, asset.userId, asset.objectPath).catch(() => {});
  }
}

export { retryAiTaggingForFailed, checkSubscription, scheduleAiTagging };
export default router;
