import { runMigrations } from "stripe-replit-sync";
import app from "./app";
import { logger } from "./lib/logger";
import { retryAiTaggingForFailed } from "./routes/assets.js";
import { setLifetimePriceId, setMonthlyPriceId } from "./routes/billing.js";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function ensureMonthlyPrice(stripe: any): Promise<string | null> {
  try {
    // Check if we already have a monthly price in the stripe.prices table
    const existingResult = await db.execute(sql`
      SELECT pr.id FROM stripe.prices pr
      WHERE pr.metadata->>'app_plan' = 'monthly'
      AND pr.active = true
      LIMIT 1
    `);
    if ((existingResult.rows?.length ?? 0) > 0) {
      const priceId = (existingResult.rows[0] as any).id;
      logger.info({ priceId }, "Found existing monthly price in DB");
      return priceId;
    }
  } catch {
    // stripe schema may not be ready yet — fall through to Stripe API
  }

  // Also check via Stripe API in case the local DB isn't synced yet
  try {
    const prices = await stripe.prices.list({ limit: 100, active: true });
    for (const price of prices.data) {
      if (price.metadata?.app_plan === "monthly") {
        logger.info({ priceId: price.id }, "Found existing monthly price via Stripe API");
        return price.id;
      }
    }
  } catch (err) {
    logger.warn({ err }, "Could not list Stripe prices");
  }

  // Create a new product + price
  try {
    const product = await stripe.products.create({
      name: "Asset Board Monthly",
      metadata: { app_plan: "monthly" },
    });
    const price = await stripe.prices.create({
      product: product.id,
      unit_amount: 900,
      currency: "usd",
      recurring: { interval: "month" },
      metadata: { app_plan: "monthly" },
    });
    logger.info({ priceId: price.id }, "Created new monthly price");
    return price.id;
  } catch (err) {
    logger.error({ err }, "Failed to create monthly price");
    return null;
  }
}

async function ensureLifetimePrice(stripe: any): Promise<string | null> {
  try {
    const existingResult = await db.execute(sql`
      SELECT pr.id FROM stripe.prices pr
      WHERE pr.metadata->>'app_plan' = 'lifetime'
      AND pr.active = true
      LIMIT 1
    `);
    if ((existingResult.rows?.length ?? 0) > 0) {
      const priceId = (existingResult.rows[0] as any).id;
      logger.info({ priceId }, "Found existing lifetime price in DB");
      return priceId;
    }
  } catch {
  }

  try {
    const prices = await stripe.prices.list({ limit: 100, active: true });
    for (const price of prices.data) {
      if (price.metadata?.app_plan === "lifetime") {
        logger.info({ priceId: price.id }, "Found existing lifetime price via Stripe API");
        return price.id;
      }
    }
  } catch (err) {
    logger.warn({ err }, "Could not list Stripe prices for lifetime");
  }

  // Create a lifetime product + price if it doesn't exist
  try {
    const product = await stripe.products.create({
      name: "Asset Board Lifetime",
      metadata: { app_plan: "lifetime" },
    });
    const price = await stripe.prices.create({
      product: product.id,
      unit_amount: 4900,
      currency: "usd",
      metadata: { app_plan: "lifetime" },
    });
    logger.info({ priceId: price.id }, "Created new lifetime price");
    return price.id;
  } catch (err) {
    logger.error({ err }, "Failed to create lifetime price");
    return null;
  }
}

async function initStripe() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.warn("DATABASE_URL not set, skipping Stripe initialization");
    return;
  }

  // Step 1: Stripe DB schema (non-fatal if it fails)
  try {
    logger.info("Initializing Stripe schema...");
    await runMigrations({ databaseUrl });
    logger.info("Stripe schema ready");
  } catch (err) {
    logger.warn({ err }, "Stripe schema migration failed (non-fatal)");
  }

  // Step 2: Get Stripe client (required for everything below)
  let stripe: any;
  try {
    const { getUncachableStripeClient } = await import("./stripeClient.js");
    stripe = await getUncachableStripeClient();
  } catch (err) {
    logger.warn({ err }, "Could not connect to Stripe — billing features unavailable");
    return;
  }

  // Step 3: Webhook setup (non-fatal)
  try {
    const { getStripeSync } = await import("./stripeClient.js");
    const stripeSync = await getStripeSync();
    const isProduction = process.env.REPLIT_DEPLOYMENT === "1";
    const productionDomain = process.env.PRODUCTION_DOMAIN;
    const webhookBaseUrl = isProduction && productionDomain
      ? `https://${productionDomain}`
      : `https://${process.env.REPLIT_DOMAINS?.split(",")[0]}`;
    await stripeSync.findOrCreateManagedWebhook(
      `${webhookBaseUrl}/api/stripe/webhook`
    );
    logger.info("Stripe webhook configured");

    stripeSync.syncBackfill().then(() => {
      logger.info("Stripe data sync complete");
    }).catch((err: any) => {
      logger.error({ err }, "Stripe data sync error (non-fatal)");
    });
  } catch (err) {
    logger.warn({ err }, "Stripe webhook setup failed (non-fatal) — continuing");
  }

  // Step 4: Ensure plan prices exist (critical — always runs regardless of webhook status)
  try {
    const [lifetimePriceId, monthlyPriceId] = await Promise.all([
      ensureLifetimePrice(stripe),
      ensureMonthlyPrice(stripe),
    ]);

    if (lifetimePriceId) {
      setLifetimePriceId(lifetimePriceId);
      logger.info({ lifetimePriceId }, "Lifetime price ID registered");
    }
    if (monthlyPriceId) {
      setMonthlyPriceId(monthlyPriceId);
      logger.info({ monthlyPriceId }, "Monthly price ID registered");
    }
  } catch (err) {
    logger.warn({ err }, "Failed to initialize plan prices (non-fatal)");
  }
}

app.listen(port, async (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  await initStripe();

  // Retry AI tagging for any assets that failed on previous runs
  retryAiTaggingForFailed().catch((err) => {
    logger.warn({ err }, "Background AI tag retry failed (non-fatal)");
  });
});
