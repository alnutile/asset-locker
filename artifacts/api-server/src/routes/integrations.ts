import { Router, type IRouter, type Request, type Response } from "express";
import { randomUUID } from "crypto";
import { db, userIntegrationsTable, assetsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { ObjectStorageService } from "../lib/objectStorage";
import { checkSubscription, scheduleAiTagging } from "./assets.js";

const router: IRouter = Router();

function requireAuth(req: Request, res: Response): boolean {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  return true;
}

const ALLOWED_PROVIDERS = ["freepik"] as const;
type AllowedProvider = (typeof ALLOWED_PROVIDERS)[number];

function isAllowedProvider(p: string): p is AllowedProvider {
  return (ALLOWED_PROVIDERS as readonly string[]).includes(p);
}

const UpsertIntegrationBody = z.object({
  provider: z.string().min(1),
  apiKey: z.string().min(1),
});

router.get("/integrations", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  try {
    const rows = await db
      .select({
        id: userIntegrationsTable.id,
        provider: userIntegrationsTable.provider,
        enabled: userIntegrationsTable.enabled,
        createdAt: userIntegrationsTable.createdAt,
        updatedAt: userIntegrationsTable.updatedAt,
      })
      .from(userIntegrationsTable)
      .where(eq(userIntegrationsTable.userId, userId));

    res.json({
      integrations: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    req.log.error({ err }, "Error listing integrations");
    res.status(500).json({ error: "Failed to list integrations" });
  }
});

router.post("/integrations", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  const parsed = UpsertIntegrationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { provider, apiKey } = parsed.data;

  if (!isAllowedProvider(provider)) {
    res.status(400).json({ error: `Unsupported provider: ${provider}` });
    return;
  }

  try {
    const existing = await db
      .select()
      .from(userIntegrationsTable)
      .where(
        and(
          eq(userIntegrationsTable.userId, userId),
          eq(userIntegrationsTable.provider, provider),
        ),
      );

    let row;
    if (existing.length > 0) {
      const [updated] = await db
        .update(userIntegrationsTable)
        .set({ apiKey, enabled: true, updatedAt: new Date() })
        .where(
          and(
            eq(userIntegrationsTable.userId, userId),
            eq(userIntegrationsTable.provider, provider),
          ),
        )
        .returning();
      row = updated;
    } else {
      const [inserted] = await db
        .insert(userIntegrationsTable)
        .values({
          id: randomUUID(),
          userId,
          provider,
          apiKey,
          enabled: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();
      row = inserted;
    }

    res.json({
      id: row.id,
      provider: row.provider,
      enabled: row.enabled,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Error upserting integration");
    res.status(500).json({ error: "Failed to save integration" });
  }
});

router.delete("/integrations/:provider", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;
  const { provider } = req.params;

  if (!isAllowedProvider(provider)) {
    res.status(400).json({ error: `Unsupported provider: ${provider}` });
    return;
  }

  try {
    const result = await db
      .delete(userIntegrationsTable)
      .where(
        and(
          eq(userIntegrationsTable.userId, userId),
          eq(userIntegrationsTable.provider, provider),
        ),
      )
      .returning();

    if (!result.length) {
      res.status(404).json({ error: "Integration not found" });
      return;
    }

    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Error deleting integration");
    res.status(500).json({ error: "Failed to delete integration" });
  }
});

interface FreepikResourceItem {
  id: number | string;
  title?: string;
  name?: string;
  type?: string;
  url?: string;
  image?: { source?: { url?: string } };
  preview_url?: string;
  thumbnails?: Array<{ url?: string }>;
}

interface FreepikApiResponse {
  data?: FreepikResourceItem[];
  meta?: {
    current_page?: number;
    last_page?: number;
    total?: number;
  };
}

router.get("/integrations/freepik/resources", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  try {
    const [integration] = await db
      .select()
      .from(userIntegrationsTable)
      .where(
        and(
          eq(userIntegrationsTable.userId, userId),
          eq(userIntegrationsTable.provider, "freepik"),
          eq(userIntegrationsTable.enabled, true),
        ),
      );

    if (!integration) {
      res.status(404).json({ error: "Freepik integration not connected" });
      return;
    }

    const query = String(req.query.query ?? "");
    const rawPage = parseInt(String(req.query.page ?? "1"), 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = 20;

    const params = new URLSearchParams({
      locale: "en-US",
      page: String(page),
      limit: String(limit),
    });
    if (query) params.set("term", query);

    const freepikRes = await fetch(
      `https://api.freepik.com/v1/resources?${params.toString()}`,
      {
        headers: {
          "X-Freepik-API-Key": integration.apiKey,
          Accept: "application/json",
        },
      },
    );

    if (!freepikRes.ok) {
      const body = await freepikRes.text();
      req.log.error({ status: freepikRes.status, body }, "Freepik API error");
      res.status(freepikRes.status).json({ error: "Freepik API request failed" });
      return;
    }

    const data = (await freepikRes.json()) as FreepikApiResponse;

    const resources = (data.data ?? []).map((item: FreepikResourceItem) => ({
      id: String(item.id),
      title: item.title ?? item.name ?? "Untitled",
      thumbnailUrl:
        item.image?.source?.url ??
        item.preview_url ??
        item.thumbnails?.[0]?.url ??
        null,
      type: item.type ?? "unknown",
      url: item.url ?? null,
    }));

    res.json({
      resources,
      meta: {
        currentPage: data.meta?.current_page ?? page,
        lastPage: data.meta?.last_page ?? 1,
        total: data.meta?.total ?? resources.length,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching Freepik resources");
    res.status(500).json({ error: "Failed to fetch Freepik resources" });
  }
});

interface FreepikDownloadResponse {
  data?: { url?: string };
  url?: string;
}

router.post("/integrations/freepik/import", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  const body = z
    .object({
      resourceId: z.string().min(1),
      title: z.string().optional(),
      collectionId: z.string().nullable().optional(),
    })
    .safeParse(req.body);

  if (!body.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { resourceId, title, collectionId } = body.data;

  const hasSub = await checkSubscription(userId);
  if (!hasSub) {
    res.status(402).json({ error: "Active subscription required" });
    return;
  }

  try {
    const [integration] = await db
      .select()
      .from(userIntegrationsTable)
      .where(
        and(
          eq(userIntegrationsTable.userId, userId),
          eq(userIntegrationsTable.provider, "freepik"),
          eq(userIntegrationsTable.enabled, true),
        ),
      );

    if (!integration) {
      res.status(404).json({ error: "Freepik integration not connected" });
      return;
    }

    const downloadRes = await fetch(
      `https://api.freepik.com/v1/resources/${resourceId}/download`,
      {
        headers: {
          "X-Freepik-API-Key": integration.apiKey,
          Accept: "application/json",
        },
      },
    );

    if (!downloadRes.ok) {
      const errBody = await downloadRes.text();
      req.log.error({ status: downloadRes.status, errBody }, "Freepik download error");
      res.status(downloadRes.status).json({ error: "Failed to get Freepik download URL" });
      return;
    }

    const downloadData = (await downloadRes.json()) as FreepikDownloadResponse;
    const downloadUrl: string | undefined =
      downloadData.data?.url ?? downloadData.url;

    if (!downloadUrl) {
      res.status(502).json({ error: "No download URL returned by Freepik" });
      return;
    }

    let parsedDownloadUrl: URL;
    try {
      parsedDownloadUrl = new URL(downloadUrl);
    } catch {
      res.status(502).json({ error: "Invalid download URL returned by Freepik" });
      return;
    }

    const allowedHosts = ["cdn.freepik.com", "img.freepik.com", "api.freepik.com"];
    if (!allowedHosts.some((h) => parsedDownloadUrl.hostname === h || parsedDownloadUrl.hostname.endsWith(`.${h}`))) {
      req.log.warn({ hostname: parsedDownloadUrl.hostname }, "Blocked SSRF attempt: disallowed download hostname");
      res.status(502).json({ error: "Download URL hostname not allowed" });
      return;
    }

    const imageRes = await fetch(parsedDownloadUrl.toString());
    if (!imageRes.ok) {
      res.status(502).json({ error: "Failed to download image from Freepik" });
      return;
    }

    const contentType = imageRes.headers.get("content-type") ?? "image/jpeg";
    const buffer = Buffer.from(await imageRes.arrayBuffer());
    const sizeBytes = buffer.length;

    const ext = contentType.includes("png")
      ? "png"
      : contentType.includes("webp")
        ? "webp"
        : "jpg";
    const filename = title
      ? `${title.replace(/[^a-z0-9]/gi, "_")}.${ext}`
      : `freepik_${resourceId}.${ext}`;

    const storage = new ObjectStorageService();
    const uploadURL = await storage.getObjectEntityUploadURL();
    const putRes = await fetch(uploadURL, {
      method: "PUT",
      body: buffer,
      headers: { "Content-Type": contentType },
    });
    if (!putRes.ok) {
      res.status(502).json({ error: "Failed to save image to storage" });
      return;
    }
    const objectPath = storage.normalizeObjectEntityPath(uploadURL);

    const assetId = randomUUID();
    const [asset] = await db
      .insert(assetsTable)
      .values({
        id: assetId,
        userId,
        objectPath,
        filename,
        contentType,
        sizeBytes,
        collectionId: collectionId ?? null,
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

    scheduleAiTagging(assetId, userId, objectPath).catch((err) =>
      req.log.error({ err }, "AI tagging failed for imported Freepik asset " + assetId),
    );
  } catch (err) {
    req.log.error({ err }, "Error importing Freepik resource");
    res.status(500).json({ error: "Failed to import Freepik resource" });
  }
});

export default router;
