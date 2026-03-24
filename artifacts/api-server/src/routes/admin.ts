import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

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

interface SummaryRow {
  total_calls: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_tokens: number;
  total_cost_usd_cents: number;
}

interface PerUserRow {
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  call_count: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  total_cost_usd_cents: number;
  success_count: number;
  failed_count: number;
  last_call_at: string | null;
}

interface RecentLogRow {
  id: string;
  user_id: string;
  user_name: string | null;
  asset_id: string | null;
  asset_filename: string | null;
  model: string;
  operation: string;
  input_tokens: number;
  output_tokens: number;
  estimated_cost_usd_cents: number;
  status: string;
  created_at: string;
}

router.get("/admin/usage", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  if (!isAdmin(userId)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  try {
    const summaryResult = await db.execute<SummaryRow>(sql`
      SELECT
        COUNT(*)::int                              AS total_calls,
        COALESCE(SUM(input_tokens), 0)::int        AS total_input_tokens,
        COALESCE(SUM(output_tokens), 0)::int       AS total_output_tokens,
        COALESCE(SUM(input_tokens + output_tokens), 0)::int AS total_tokens,
        COALESCE(SUM(estimated_cost_usd_cents), 0)::int     AS total_cost_usd_cents
      FROM ai_usage_logs
    `);

    const perUserResult = await db.execute<PerUserRow>(sql`
      SELECT
        l.user_id,
        u.name                                      AS user_name,
        u.email                                     AS user_email,
        COUNT(*)::int                               AS call_count,
        COALESCE(SUM(l.input_tokens), 0)::int       AS input_tokens,
        COALESCE(SUM(l.output_tokens), 0)::int      AS output_tokens,
        COALESCE(SUM(l.input_tokens + l.output_tokens), 0)::int AS total_tokens,
        COALESCE(SUM(l.estimated_cost_usd_cents), 0)::int       AS total_cost_usd_cents,
        COUNT(*) FILTER (WHERE l.status = 'success')::int       AS success_count,
        COUNT(*) FILTER (WHERE l.status = 'failed')::int        AS failed_count,
        MAX(l.created_at)                           AS last_call_at
      FROM ai_usage_logs l
      LEFT JOIN users u ON u.id = l.user_id
      GROUP BY l.user_id, u.name, u.email
      ORDER BY total_cost_usd_cents DESC
    `);

    const recentLogsResult = await db.execute<RecentLogRow>(sql`
      SELECT
        l.id,
        l.user_id,
        u.name       AS user_name,
        l.asset_id,
        a.filename   AS asset_filename,
        l.model,
        l.operation,
        l.input_tokens,
        l.output_tokens,
        l.estimated_cost_usd_cents,
        l.status,
        l.created_at
      FROM ai_usage_logs l
      LEFT JOIN users u ON u.id = l.user_id
      LEFT JOIN assets a ON a.id = l.asset_id
      ORDER BY l.created_at DESC
      LIMIT 50
    `);

    const summary = summaryResult.rows[0];

    res.json({
      summary: {
        totalCalls: summary?.total_calls ?? 0,
        totalInputTokens: summary?.total_input_tokens ?? 0,
        totalOutputTokens: summary?.total_output_tokens ?? 0,
        totalTokens: summary?.total_tokens ?? 0,
        totalCostUsdCents: summary?.total_cost_usd_cents ?? 0,
        totalCostUsd: ((summary?.total_cost_usd_cents ?? 0) / 100).toFixed(6),
      },
      perUser: perUserResult.rows.map((row) => ({
        userId: row.user_id,
        userName: row.user_name,
        userEmail: row.user_email,
        callCount: row.call_count,
        inputTokens: row.input_tokens,
        outputTokens: row.output_tokens,
        totalTokens: row.total_tokens,
        totalCostUsdCents: row.total_cost_usd_cents,
        totalCostUsd: (row.total_cost_usd_cents / 100).toFixed(6),
        successCount: row.success_count,
        failedCount: row.failed_count,
        lastCallAt: row.last_call_at,
      })),
      recentLogs: recentLogsResult.rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        userName: row.user_name,
        assetId: row.asset_id,
        assetFilename: row.asset_filename,
        model: row.model,
        operation: row.operation,
        inputTokens: row.input_tokens,
        outputTokens: row.output_tokens,
        estimatedCostUsdCents: row.estimated_cost_usd_cents,
        estimatedCostUsd: (row.estimated_cost_usd_cents / 100).toFixed(6),
        status: row.status,
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    req.log.error({ err: error }, "Error fetching admin usage");
    res.status(500).json({ error: "Failed to fetch usage data" });
  }
});

export default router;
