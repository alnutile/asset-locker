import { getUncachableStripeClient } from '../src/stripeClient';

async function createProducts() {
  try {
    const stripe = await getUncachableStripeClient();

    console.log('Checking for existing Asset Board Lifetime product...');
    const existing = await stripe.products.search({
      query: "name:'Asset Board Lifetime' AND active:'true'"
    });

    if (existing.data.length > 0) {
      const product = existing.data[0];
      console.log(`Lifetime product already exists: ${product.id}`);
      const prices = await stripe.prices.list({ product: product.id, active: true });
      if (prices.data.length > 0) {
        console.log(`Existing price: ${prices.data[0].id} — $${(prices.data[0].unit_amount! / 100).toFixed(2)}`);
      }
      return;
    }

    console.log('Creating Asset Board Lifetime product...');
    const lifetimeProduct = await stripe.products.create({
      name: 'Asset Board Lifetime',
      description: 'Lifetime access to Asset Board — unlimited uploads, AI tagging, collections, and global search.',
    });
    console.log(`Created product: ${lifetimeProduct.name} (${lifetimeProduct.id})`);

    const lifetimePrice = await stripe.prices.create({
      product: lifetimeProduct.id,
      unit_amount: 4900,
      currency: 'usd',
    });
    console.log(`Created one-time price: $49.00 lifetime (${lifetimePrice.id})`);

    console.log('Products created successfully!');
  } catch (error: any) {
    console.error('Error creating products:', error.message);
    process.exit(1);
  }
}

createProducts();
