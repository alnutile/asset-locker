import { pgTable, text, integer, timestamp, jsonb, unique, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const assetsTable = pgTable("assets", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  objectPath: text("object_path").notNull(),
  filename: text("filename").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  aiTags: jsonb("ai_tags").$type<string[]>().notNull().default([]),
  userTags: jsonb("user_tags").$type<string[]>().notNull().default([]),
  aiTagsStatus: text("ai_tags_status").notNull().default("pending"),
  collectionId: text("collection_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const collectionsTable = pgTable("collections", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const aiUsageLogsTable = pgTable("ai_usage_logs", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  assetId: text("asset_id"),
  model: text("model").notNull(),
  operation: text("operation").notNull(),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  estimatedCostUsdCents: integer("estimated_cost_usd_cents").notNull().default(0),
  status: text("status").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const roadmapItemsTable = pgTable("roadmap_items", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  status: text("status").notNull().default("planned"),
  displayOrder: integer("display_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const roadmapVotesTable = pgTable("roadmap_votes", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull(),
  userId: text("user_id").notNull(),
  vote: text("vote").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  unique("roadmap_votes_item_user_unique").on(t.itemId, t.userId),
]);

export const userIntegrationsTable = pgTable("user_integrations", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  provider: text("provider").notNull(),
  apiKey: text("api_key").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  unique("user_integrations_user_provider_unique").on(t.userId, t.provider),
]);

export const insertAssetSchema = createInsertSchema(assetsTable);
export const insertCollectionSchema = createInsertSchema(collectionsTable);
export const insertAiUsageLogSchema = createInsertSchema(aiUsageLogsTable);
export const insertRoadmapItemSchema = createInsertSchema(roadmapItemsTable);
export const insertRoadmapVoteSchema = createInsertSchema(roadmapVotesTable);

export type Asset = typeof assetsTable.$inferSelect;
export type InsertAsset = z.infer<typeof insertAssetSchema>;
export type Collection = typeof collectionsTable.$inferSelect;
export type InsertCollection = z.infer<typeof insertCollectionSchema>;
export type AiUsageLog = typeof aiUsageLogsTable.$inferSelect;
export type RoadmapItem = typeof roadmapItemsTable.$inferSelect;
export type RoadmapVote = typeof roadmapVotesTable.$inferSelect;
export type UserIntegration = typeof userIntegrationsTable.$inferSelect;
