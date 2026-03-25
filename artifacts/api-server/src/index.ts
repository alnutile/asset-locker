import { runMigrations } from "stripe-replit-sync";
import app from "./app";
import { logger } from "./lib/logger";
import { retryAiTaggingForFailed } from "./routes/assets.js";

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

async function initStripe() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.warn("DATABASE_URL not set, skipping Stripe initialization");
    return;
  }

  try {
    logger.info("Initializing Stripe schema...");
    await runMigrations({ databaseUrl });
    logger.info("Stripe schema ready");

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
  } catch (error) {
    logger.warn({ err: error }, "Stripe initialization failed — billing features unavailable until Stripe is connected");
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
