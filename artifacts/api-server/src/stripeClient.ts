import Stripe from 'stripe';

async function getConnectorCredentials(): Promise<{ secretKey: string } | null> {
  try {
    const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
    const xReplitToken = process.env.REPL_IDENTITY
      ? 'repl ' + process.env.REPL_IDENTITY
      : process.env.WEB_REPL_RENEWAL
        ? 'depl ' + process.env.WEB_REPL_RENEWAL
        : null;

    if (!xReplitToken || !hostname) return null;

    const connectorName = 'stripe';
    const isProduction = process.env.REPLIT_DEPLOYMENT === '1';
    const targetEnvironment = isProduction ? 'production' : 'development';

    const url = new URL(`https://${hostname}/api/v2/connection`);
    url.searchParams.set('include_secrets', 'true');
    url.searchParams.set('connector_names', connectorName);
    url.searchParams.set('environment', targetEnvironment);

    const response = await fetch(url.toString(), {
      headers: {
        'Accept': 'application/json',
        'X-Replit-Token': xReplitToken,
      },
    });

    const data = await response.json();
    const connectionSettings = data.items?.[0];

    if (!connectionSettings?.settings?.secret) return null;

    return { secretKey: connectionSettings.settings.secret };
  } catch {
    return null;
  }
}

async function getStripeSecretKeyInternal(): Promise<string> {
  const isProduction = process.env.REPLIT_DEPLOYMENT === '1';

  // In production, prefer the explicit STRIPE_SECRET_KEY env var (live key)
  if (isProduction && process.env.STRIPE_SECRET_KEY) {
    return process.env.STRIPE_SECRET_KEY;
  }

  // Fall back to the Replit Stripe connector (development / sandbox)
  const connectorCreds = await getConnectorCredentials();
  if (connectorCreds) return connectorCreds.secretKey;

  // Last resort: use STRIPE_SECRET_KEY if set in any environment
  if (process.env.STRIPE_SECRET_KEY) return process.env.STRIPE_SECRET_KEY;

  throw new Error('Stripe secret key not found. Set STRIPE_SECRET_KEY for production or connect the Stripe integration for development.');
}

export async function getUncachableStripeClient(): Promise<Stripe> {
  const secretKey = await getStripeSecretKeyInternal();
  return new Stripe(secretKey, {
    apiVersion: '2025-08-27.basil' as any,
  });
}

export async function getStripeSecretKey(): Promise<string> {
  return getStripeSecretKeyInternal();
}

let stripeSync: any = null;

export async function getStripeSync() {
  if (!stripeSync) {
    const { StripeSync } = await import('stripe-replit-sync');
    const secretKey = await getStripeSecretKey();
    stripeSync = new StripeSync({
      poolConfig: {
        connectionString: process.env.DATABASE_URL!,
        max: 2,
      },
      stripeSecretKey: secretKey,
    });
  }
  return stripeSync;
}
