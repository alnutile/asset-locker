import { Router, type IRouter, type Request, type Response } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  CreateCheckoutSessionBody,
  GetBillingStatusResponse,
  CreateCheckoutSessionResponse,
  CreatePortalSessionResponse,
  ListProductsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

let _lifetimePriceId: string | null = null;
let _monthlyPriceId: string | null = null;

export function setLifetimePriceId(id: string) {
  _lifetimePriceId = id;
}

export function setMonthlyPriceId(id: string) {
  _monthlyPriceId = id;
}

export function getLifetimePriceId() {
  return _lifetimePriceId;
}

export function getMonthlyPriceId() {
  return _monthlyPriceId;
}

function requireAuth(req: Request, res: Response): boolean {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  return true;
}

async function getStripeCustomerId(userId: string): Promise<string | null> {
  const { db: dbConn, usersTable } = await import("@workspace/db");
  const { eq } = await import("drizzle-orm");
  const [user] = await dbConn.select().from(usersTable).where(eq(usersTable.id, userId));
  if (!user?.email) return null;

  // Try sync DB first (fast)
  try {
    const result = await db.execute(sql`
      SELECT id FROM stripe.customers WHERE email = ${user.email} LIMIT 1
    `);
    const id = (result.rows?.[0] as any)?.id ?? null;
    if (id) return id;
  } catch {
    // stripe schema not ready — fall through
  }

  // Fall back to Stripe API directly
  try {
    const { getUncachableStripeClient } = await import("../stripeClient.js");
    const stripe = await getUncachableStripeClient();
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    return customers.data[0]?.id ?? null;
  } catch {
    return null;
  }
}

function getLifetimeCap(): number {
  const envVal = process.env.LIFETIME_SALES_CAP;
  if (envVal) {
    const parsed = parseInt(envVal, 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return 100;
}

async function getLifetimeSoldCount(): Promise<number> {
  try {
    const result = await db.execute(sql`
      SELECT COUNT(*) as count FROM stripe.payment_intents
      WHERE status = 'succeeded'
      AND metadata->>'lifetime' = 'true'
    `);
    return parseInt((result.rows?.[0] as any)?.count ?? "0", 10);
  } catch {
    return 0;
  }
}

router.get("/billing/status", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  res.set("Cache-Control", "no-store");

  try {
    const { db: dbConn, usersTable } = await import("@workspace/db");
    const { eq } = await import("drizzle-orm");
    const [user] = await dbConn.select().from(usersTable).where(eq(usersTable.id, userId));

    let hasActive = false;
    let plan: string | null = null;
    let subscriptionId: string | null = null;
    let currentPeriodEnd: string | null = null;

    // 1. Check active subscriptions via customer email
    if (user?.email) {
      try {
        const subsResult = await db.execute(sql`
          SELECT s.id, s.current_period_end, p.name
          FROM stripe.subscriptions s
          JOIN stripe.customers c ON c.id = s.customer
          LEFT JOIN stripe.prices pr ON pr.id = (s.items->0->>'price')
          LEFT JOIN stripe.products p ON p.id = pr.product
          WHERE c.email = ${user.email}
          AND s.status IN ('active', 'trialing')
          LIMIT 1
        `);
        if ((subsResult.rows?.length ?? 0) > 0) {
          const row = subsResult.rows[0] as any;
          hasActive = true;
          subscriptionId = row.id;
          plan = row.name ?? "Subscription";
          currentPeriodEnd = row.current_period_end ?? null;
        }
      } catch {
      }
    }

    // 2. Check lifetime payment by userId in metadata (most reliable — works for guest checkouts)
    if (!hasActive) {
      try {
        const piResult = await db.execute(sql`
          SELECT id FROM stripe.payment_intents
          WHERE status = 'succeeded'
          AND metadata->>'userId' = ${userId}
          LIMIT 1
        `);
        if ((piResult.rows?.length ?? 0) > 0) {
          hasActive = true;
          plan = "Lifetime Access";
        }
      } catch {
      }
    }

    // 3. Fallback: check checkout_sessions by customer_email with payment_status=paid
    if (!hasActive && user?.email) {
      try {
        const csResult = await db.execute(sql`
          SELECT id FROM stripe.checkout_sessions
          WHERE customer_email = ${user.email}
          AND payment_status = 'paid'
          LIMIT 1
        `);
        if ((csResult.rows?.length ?? 0) > 0) {
          hasActive = true;
          plan = "Lifetime Access";
        }
      } catch {
      }
    }

    // 4. Direct Stripe API fallback — used when DB sync tables are unavailable (e.g. fresh production deploy)
    if (!hasActive) {
      try {
        const { getUncachableStripeClient } = await import("../stripeClient.js");
        const stripe = await getUncachableStripeClient();

        // Search payment intents by userId metadata
        const piSearch = await stripe.paymentIntents.search({
          query: `metadata['userId']:'${userId}' AND status:'succeeded'`,
          limit: 1,
        });
        if (piSearch.data.length > 0) {
          hasActive = true;
          plan = "Lifetime Access";
        }

        // Also check via customer email — subscriptions AND payment intents
        if (!hasActive && user?.email) {
          const customers = await stripe.customers.list({ email: user.email, limit: 1 });
          if (customers.data.length > 0) {
            const customerId = customers.data[0].id;

            // Check active subscriptions
            const subs = await stripe.subscriptions.list({
              customer: customerId,
              status: "active",
              limit: 1,
            });
            if (subs.data.length > 0) {
              hasActive = true;
              plan = "Subscription";
            }

            // Check succeeded payment intents (lifetime purchases without userId metadata)
            if (!hasActive) {
              const pis = await stripe.paymentIntents.list({
                customer: customerId,
                limit: 10,
              });
              if (pis.data.some((pi) => pi.status === "succeeded")) {
                hasActive = true;
                plan = "Lifetime Access";
              }
            }
          }
        }
      } catch (stripeErr) {
        req.log.warn({ err: stripeErr }, "Direct Stripe API fallback failed");
      }
    }

    res.json(GetBillingStatusResponse.parse({
      hasActiveSubscription: hasActive,
      plan: plan ?? null,
      subscriptionId: subscriptionId ?? null,
      currentPeriodEnd: currentPeriodEnd ? String(currentPeriodEnd) : null,
    }));
  } catch (error) {
    req.log.error({ err: error }, "Error getting billing status");
    res.status(500).json({ error: "Failed to get billing status" });
  }
});

router.get("/billing/plans", async (req: Request, res: Response) => {
  res.set("Cache-Control", "no-store");

  let lifetimePriceId = _lifetimePriceId;
  let monthlyPriceId = _monthlyPriceId;

  // If in-memory IDs are not yet populated (server still initializing), look them up now
  if (!lifetimePriceId || !monthlyPriceId) {
    try {
      // Try DB first (fast)
      if (!lifetimePriceId) {
        const r = await db.execute(sql`
          SELECT id FROM stripe.prices WHERE metadata->>'app_plan' = 'lifetime' AND active = true LIMIT 1
        `);
        if (r.rows?.length) lifetimePriceId = (r.rows[0] as any).id;
      }
      if (!monthlyPriceId) {
        const r = await db.execute(sql`
          SELECT id FROM stripe.prices WHERE metadata->>'app_plan' = 'monthly' AND active = true LIMIT 1
        `);
        if (r.rows?.length) monthlyPriceId = (r.rows[0] as any).id;
      }
    } catch {
      // DB not ready — fall through to Stripe API
    }

    // Stripe API: find or create prices
    if (!lifetimePriceId || !monthlyPriceId) {
      try {
        const { getUncachableStripeClient } = await import("../stripeClient.js");
        const stripe = await getUncachableStripeClient();

        // Search existing prices first
        const prices = await stripe.prices.list({ limit: 100, active: true });
        for (const price of prices.data) {
          if (!lifetimePriceId && price.metadata?.app_plan === "lifetime") {
            lifetimePriceId = price.id;
            setLifetimePriceId(price.id);
          }
          if (!monthlyPriceId && price.metadata?.app_plan === "monthly") {
            monthlyPriceId = price.id;
            setMonthlyPriceId(price.id);
          }
        }

        // Create lifetime price if still missing
        if (!lifetimePriceId) {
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
            lifetimePriceId = price.id;
            setLifetimePriceId(price.id);
          } catch (createErr) {
            req.log.error({ err: createErr }, "Failed to create lifetime price");
          }
        }

        // Create monthly price if still missing
        if (!monthlyPriceId) {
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
            monthlyPriceId = price.id;
            setMonthlyPriceId(price.id);
          } catch (createErr) {
            req.log.error({ err: createErr }, "Failed to create monthly price");
          }
        }
      } catch {
        // Stripe API unavailable — return what we have
      }
    }
  }

  res.json({ lifetimePriceId, monthlyPriceId });
});

router.get("/billing/lifetime-slots", async (req: Request, res: Response) => {
  res.set("Cache-Control", "no-store");
  const total = getLifetimeCap();
  const sold = await getLifetimeSoldCount();
  res.json({
    sold,
    total,
    available: sold < total,
  });
});

router.get("/billing/products", async (req: Request, res: Response) => {
  try {
    const productsResult = await db.execute(sql`
      SELECT p.id, p.name, p.description,
        json_agg(json_build_object(
          'id', pr.id,
          'unitAmount', pr.unit_amount,
          'currency', pr.currency,
          'type', pr.type,
          'interval', pr.recurring->>'interval'
        )) as prices
      FROM stripe.products p
      LEFT JOIN stripe.prices pr ON pr.product = p.id AND pr.active = true
      WHERE p.active = true
      GROUP BY p.id, p.name, p.description
      ORDER BY p.created DESC
    `);

    const products = (productsResult.rows ?? []).map((r: any) => ({
      id: r.id,
      name: r.name,
      description: r.description ?? null,
      prices: (Array.isArray(r.prices) ? r.prices : []).filter((p: any) => p.id),
    }));

    res.json(ListProductsResponse.parse({ products }));
  } catch (error) {
    req.log.error({ err: error }, "Error listing products");
    res.json(ListProductsResponse.parse({ products: [] }));
  }
});

router.post("/billing/checkout", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  const parsed = CreateCheckoutSessionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  try {
    const { getUncachableStripeClient } = await import("../stripeClient.js");
    const stripe = await getUncachableStripeClient();

    const { db: dbConn, usersTable } = await import("@workspace/db");
    const { eq } = await import("drizzle-orm");
    const [user] = await dbConn.select().from(usersTable).where(eq(usersTable.id, userId));

    const isProduction = process.env.REPLIT_DEPLOYMENT === "1";
    const productionDomain = process.env.PRODUCTION_DOMAIN;
    const origin = isProduction && productionDomain
      ? `https://${productionDomain}`
      : `https://${process.env.REPLIT_DOMAINS?.split(",")[0]}`;
    const successUrl = `${origin}/?checkout=success`;
    const cancelUrl = `${origin}/?checkout=cancelled`;

    const sessionParams: any = {
      mode: "payment",
      line_items: [{ price: parsed.data.priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: { userId, lifetime: "true", type: "lifetime" },
      payment_intent_data: { metadata: { userId, lifetime: "true", type: "lifetime" } },
    };

    if (user?.email) {
      sessionParams.customer_email = user.email;
    }

    // Determine if this is a recurring price — check local DB first, then Stripe API as fallback
    let isRecurring = false;
    let recurringResolved = false;

    // 1. Try local DB (fast path, may not be populated yet if sync is lagging)
    try {
      const priceResult = await db.execute(sql`
        SELECT type, recurring FROM stripe.prices WHERE id = ${parsed.data.priceId} LIMIT 1
      `);
      const priceRow = priceResult.rows?.[0] as any;
      if (priceRow !== undefined) {
        isRecurring = priceRow?.type === "recurring" || priceRow?.recurring != null;
        recurringResolved = true;
      }
    } catch {
    }

    // 2. If local DB had no row, fall back to Stripe API for authoritative answer
    if (!recurringResolved) {
      try {
        const stripePrice = await stripe.prices.retrieve(parsed.data.priceId);
        isRecurring = stripePrice.type === "recurring";
        recurringResolved = true;
      } catch (err) {
        req.log.warn({ err, priceId: parsed.data.priceId }, "Could not retrieve price from Stripe API; defaulting to one-time");
      }
    }

    if (isRecurring) {
      sessionParams.mode = "subscription";
      delete sessionParams.payment_intent_data;
      delete sessionParams.metadata;
    } else {
      // Lifetime purchase — check the cap before creating the session
      const total = getLifetimeCap();
      const sold = await getLifetimeSoldCount();
      if (sold >= total) {
        res.status(409).json({ error: "sold_out" });
        return;
      }
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    res.json(CreateCheckoutSessionResponse.parse({ url: session.url! }));
  } catch (error) {
    req.log.error({ err: error }, "Error creating checkout session");
    res.status(500).json({ error: "Failed to create checkout session" });
  }
});

router.post("/billing/portal", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;

  try {
    const customerId = await getStripeCustomerId(userId);
    if (!customerId) {
      res.status(404).json({ error: "No billing account found" });
      return;
    }

    const { getUncachableStripeClient } = await import("../stripeClient.js");
    const stripe = await getUncachableStripeClient();

    const isProduction = process.env.REPLIT_DEPLOYMENT === "1";
    const productionDomain = process.env.PRODUCTION_DOMAIN;
    const origin = isProduction && productionDomain
      ? `https://${productionDomain}`
      : `https://${process.env.REPLIT_DOMAINS?.split(",")[0]}`;
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: origin,
    });

    res.json(CreatePortalSessionResponse.parse({ url: session.url }));
  } catch (error) {
    req.log.error({ err: error }, "Error creating portal session");
    res.status(500).json({ error: "Failed to create portal session" });
  }
});

export default router;
