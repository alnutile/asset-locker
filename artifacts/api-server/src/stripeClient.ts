import Stripe from 'stripe';
import { StripeSync } from 'stripe-replit-sync';

const REPLIT_CONNECTORS_HOSTNAME = process.env.REPLIT_CONNECTORS_HOSTNAME;
const REPL_IDENTITY = process.env.REPL_IDENTITY;
const WEB_REPL_RENEWAL = process.env.WEB_REPL_RENEWAL;

if (!REPLIT_CONNECTORS_HOSTNAME || !REPL_IDENTITY) {
  throw new Error(
    'Missing Replit connector environment variables. ' +
    'Please connect Stripe via the Replit integrations panel.'
  );
}

async function getStripeCredentials(): Promise<{ publishableKey: string; secretKey: string }> {
  const response = await fetch(
    `https://${REPLIT_CONNECTORS_HOSTNAME}/v1/stripe/credentials`,
    {
      headers: {
        'X-Replit-Identity': REPL_IDENTITY!,
        ...(WEB_REPL_RENEWAL ? { 'X-Replit-Renewal': WEB_REPL_RENEWAL } : {}),
      },
    }
  );

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error');
    throw new Error(`Failed to get Stripe credentials: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  if (!data.secretKey) {
    throw new Error('No Stripe secret key returned from credentials endpoint');
  }

  return data;
}

export async function getUncachableStripeClient(): Promise<Stripe> {
  const { secretKey } = await getStripeCredentials();
  return new Stripe(secretKey, { apiVersion: '2025-01-27.acacia' });
}

let stripeSyncInstance: StripeSync | null = null;

export async function getStripeSync(): Promise<StripeSync> {
  if (!stripeSyncInstance) {
    const { secretKey } = await getStripeCredentials();
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error('DATABASE_URL required');
    stripeSyncInstance = new StripeSync({ secretKey, databaseUrl });
  }
  return stripeSyncInstance;
}
