import { Router, type IRouter, type Request, type Response } from "express";
import { randomUUID } from "crypto";
import { db, roadmapItemsTable, roadmapVotesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";

const router: IRouter = Router();

function requireAuth(req: Request, res: Response): boolean {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  return true;
}

function isAdmin(userId: string): boolean {
  const adminIds = (process.env.ADMIN_USER_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return adminIds.includes(userId);
}

function requireAdmin(req: Request, res: Response): boolean {
  if (!requireAuth(req, res)) return false;
  if (!isAdmin(req.user!.id)) {
    res.status(403).json({ error: "Forbidden" });
    return false;
  }
  return true;
}

async function getItemWithVotes(id: string, userId: string | null): Promise<ItemRow | null> {
  const result = await db.execute<ItemRow>(sql`
    SELECT
      ri.id,
      ri.title,
      ri.description,
      ri.status,
      ri.display_order,
      ri.created_at,
      ri.updated_at,
      COUNT(CASE WHEN rv.vote = 'up' THEN 1 END)::text   AS vote_up,
      COUNT(CASE WHEN rv.vote = 'down' THEN 1 END)::text AS vote_down,
      MAX(CASE WHEN rv.user_id = ${userId ?? ""} THEN rv.vote END) AS my_vote
    FROM roadmap_items ri
    LEFT JOIN roadmap_votes rv ON rv.item_id = ri.id
    WHERE ri.id = ${id}
    GROUP BY ri.id
  `);
  return result.rows[0] ?? null;
}

interface ItemRow {
  id: string;
  title: string;
  description: string | null;
  status: string;
  display_order: number;
  created_at: Date;
  updated_at: Date;
  vote_up: string;
  vote_down: string;
  my_vote: string | null;
}

interface FormattedItem {
  id: string;
  title: string;
  description: string | null;
  status: string;
  displayOrder: number;
  voteUp: number;
  voteDown: number;
  myVote: string | null;
  createdAt: string;
  updatedAt: string;
}

function formatItem(row: ItemRow): FormattedItem {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? null,
    status: row.status,
    displayOrder: row.display_order,
    voteUp: parseInt(row.vote_up ?? "0", 10),
    voteDown: parseInt(row.vote_down ?? "0", 10),
    myVote: row.my_vote ?? null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

router.get("/roadmap", async (req: Request, res: Response) => {
  const userId = req.isAuthenticated() ? req.user!.id : null;

  try {
    const result = await db.execute<ItemRow>(sql`
      SELECT
        ri.id,
        ri.title,
        ri.description,
        ri.status,
        ri.display_order,
        ri.created_at,
        ri.updated_at,
        COUNT(CASE WHEN rv.vote = 'up' THEN 1 END)::text   AS vote_up,
        COUNT(CASE WHEN rv.vote = 'down' THEN 1 END)::text AS vote_down,
        MAX(CASE WHEN rv.user_id = ${userId ?? ""} THEN rv.vote END) AS my_vote
      FROM roadmap_items ri
      LEFT JOIN roadmap_votes rv ON rv.item_id = ri.id
      GROUP BY ri.id
      ORDER BY
        CASE ri.status WHEN 'in_progress' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END,
        ri.display_order ASC,
        ri.created_at ASC
    `);

    res.json({ items: result.rows.map(formatItem) });
  } catch (error) {
    req.log.error({ err: error }, "Error listing roadmap items");
    res.status(500).json({ error: "Failed to list roadmap items" });
  }
});

router.post("/roadmap", async (req: Request, res: Response) => {
  if (!requireAdmin(req, res)) return;

  const { title, description, status = "planned", displayOrder = 0 } = req.body;
  if (!title || typeof title !== "string" || !title.trim()) {
    res.status(400).json({ error: "title is required" });
    return;
  }
  const validStatuses = ["in_progress", "planned", "idea"];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: "Invalid status" });
    return;
  }

  try {
    const id = randomUUID();
    await db.insert(roadmapItemsTable).values({
      id,
      title: title.trim(),
      description: description ?? null,
      status,
      displayOrder: Number(displayOrder) || 0,
    });

    const row = await getItemWithVotes(id, req.user!.id);
    if (!row) {
      res.status(500).json({ error: "Failed to retrieve created item" });
      return;
    }
    res.status(201).json(formatItem(row));
  } catch (error) {
    req.log.error({ err: error }, "Error creating roadmap item");
    res.status(500).json({ error: "Failed to create roadmap item" });
  }
});

router.patch("/roadmap/:id", async (req: Request, res: Response) => {
  if (!requireAdmin(req, res)) return;
  const { id } = req.params;

  const { title, description, status, displayOrder } = req.body;
  if (title !== undefined && (!title || !String(title).trim())) {
    res.status(400).json({ error: "title must not be empty" });
    return;
  }
  const validStatuses = ["in_progress", "planned", "idea"];
  if (status !== undefined && !validStatuses.includes(status)) {
    res.status(400).json({ error: "Invalid status" });
    return;
  }

  try {
    const [existing] = await db
      .select()
      .from(roadmapItemsTable)
      .where(eq(roadmapItemsTable.id, id));

    if (!existing) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    await db
      .update(roadmapItemsTable)
      .set({
        ...(title !== undefined ? { title: String(title).trim() } : {}),
        ...(description !== undefined ? { description: description ?? null } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(displayOrder !== undefined ? { displayOrder: Number(displayOrder) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(roadmapItemsTable.id, id));

    const row = await getItemWithVotes(id, req.user!.id);
    if (!row) {
      res.status(500).json({ error: "Failed to retrieve updated item" });
      return;
    }
    res.json(formatItem(row));
  } catch (error) {
    req.log.error({ err: error }, "Error updating roadmap item");
    res.status(500).json({ error: "Failed to update roadmap item" });
  }
});

router.delete("/roadmap/:id", async (req: Request, res: Response) => {
  if (!requireAdmin(req, res)) return;
  const { id } = req.params;

  try {
    const [existing] = await db
      .select()
      .from(roadmapItemsTable)
      .where(eq(roadmapItemsTable.id, id));

    if (!existing) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    await db.delete(roadmapVotesTable).where(eq(roadmapVotesTable.itemId, id));
    await db.delete(roadmapItemsTable).where(eq(roadmapItemsTable.id, id));

    res.status(204).send();
  } catch (error) {
    req.log.error({ err: error }, "Error deleting roadmap item");
    res.status(500).json({ error: "Failed to delete roadmap item" });
  }
});

router.post("/roadmap/:id/vote", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;
  const { id } = req.params;
  const { vote } = req.body;

  const validVotes = ["up", "down", null];
  if (!validVotes.includes(vote)) {
    res.status(400).json({ error: "vote must be 'up', 'down', or null" });
    return;
  }

  try {
    const [item] = await db
      .select()
      .from(roadmapItemsTable)
      .where(eq(roadmapItemsTable.id, id));

    if (!item) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const [existingVote] = await db
      .select()
      .from(roadmapVotesTable)
      .where(and(eq(roadmapVotesTable.itemId, id), eq(roadmapVotesTable.userId, userId)));

    if (vote === null || (existingVote && existingVote.vote === vote)) {
      // Remove vote (toggle off or explicit null)
      if (existingVote) {
        await db.delete(roadmapVotesTable).where(eq(roadmapVotesTable.id, existingVote.id));
      }
    } else if (existingVote) {
      // Switch vote
      await db
        .update(roadmapVotesTable)
        .set({ vote })
        .where(eq(roadmapVotesTable.id, existingVote.id));
    } else {
      // New vote
      await db.insert(roadmapVotesTable).values({
        id: randomUUID(),
        itemId: id,
        userId,
        vote,
      });
    }

    const row = await getItemWithVotes(id, userId);
    if (!row) {
      res.status(500).json({ error: "Failed to retrieve item after vote" });
      return;
    }
    res.json(formatItem(row));
  } catch (error) {
    req.log.error({ err: error }, "Error voting on roadmap item");
    res.status(500).json({ error: "Failed to vote" });
  }
});

export default router;
