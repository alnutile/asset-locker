import { useListProducts, useCreateCheckoutSession } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";

export default function Paywall() {
  const { data, isLoading } = useListProducts();
  const { mutate: createCheckout, isPending } = useCreateCheckoutSession();

  const handleSubscribe = (priceId: string) => {
    createCheckout(
      { data: { priceId } },
      {
        onSuccess: (res) => {
          window.location.href = res.url;
        }
      }
    );
  };

  const handleLogout = () => {
    window.location.href = "/api/logout";
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const products = data?.products || [];

  return (
    <div className="min-h-screen bg-background relative py-20 px-4">
      <div className="absolute top-4 right-4 z-10">
        <Button variant="ghost" onClick={handleLogout}>Sign out</Button>
      </div>

      <div className="max-w-5xl mx-auto relative z-10">
        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-5xl font-display font-bold text-white mb-4">Unlock Asset Board</h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            Get unlimited storage and advanced AI vision tagging for all your creative assets.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {products.map((product, idx) => {
            const price = product.prices[0];
            if (!price) return null;
            
            const isLifetime = !price.interval;
            const amount = price.unitAmount ? (price.unitAmount / 100).toFixed(2) : "0.00";

            return (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1 }}
                className={`rounded-3xl border p-8 flex flex-col relative overflow-hidden ${
                  isLifetime ? 'border-primary bg-primary/5' : 'border-white/10 bg-card'
                }`}
              >
                {isLifetime && (
                  <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-primary to-blue-400" />
                )}
                
                <h3 className="text-2xl font-display font-semibold text-white mb-2">{product.name}</h3>
                <p className="text-muted-foreground mb-6 h-12">{product.description}</p>
                
                <div className="mb-8">
                  <span className="text-5xl font-bold text-white">${amount}</span>
                  <span className="text-muted-foreground ml-2">
                    {price.interval ? `/${price.interval}` : 'one-time'}
                  </span>
                </div>

                <ul className="space-y-4 mb-8 flex-1">
                  {['Unlimited image uploads', 'Automatic AI vision tagging', 'Custom collections', 'Lightning fast global search'].map((feature) => (
                    <li key={feature} className="flex items-center text-gray-300">
                      <CheckCircle2 className="h-5 w-5 text-primary mr-3 shrink-0" />
                      {feature}
                    </li>
                  ))}
                </ul>

                <Button 
                  size="lg" 
                  className="w-full text-lg h-14"
                  variant={isLifetime ? 'default' : 'secondary'}
                  onClick={() => handleSubscribe(price.id)}
                  disabled={isPending}
                >
                  {isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Get Started'}
                </Button>
              </motion.div>
            );
          })}
        </div>
        
        {products.length === 0 && (
          <div className="text-center text-muted-foreground p-12 border border-white/5 rounded-2xl bg-white/5">
            No pricing plans configured yet.
          </div>
        )}
      </div>
    </div>
  );
}
