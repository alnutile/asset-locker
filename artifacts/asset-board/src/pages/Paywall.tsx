import { useCreateCheckoutSession } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";

const PRICE_ID = import.meta.env.VITE_STRIPE_PRICE_ID as string | undefined;

const FEATURES = [
  "Unlimited image uploads",
  "Automatic AI vision tagging",
  "Custom collections",
  "Lightning fast global search",
];

export default function Paywall() {
  const { mutate: createCheckout, isPending } = useCreateCheckoutSession();

  const handleSubscribe = () => {
    if (!PRICE_ID) return;
    createCheckout(
      { data: { priceId: PRICE_ID } },
      {
        onSuccess: (res) => {
          window.location.href = res.url;
        },
      }
    );
  };

  const handleLogout = () => {
    window.location.href = "/api/logout";
  };

  return (
    <div className="min-h-screen bg-background relative py-20 px-4">
      <div className="absolute top-4 right-4 z-10">
        <Button variant="ghost" onClick={handleLogout}>Sign out</Button>
      </div>

      <div className="max-w-lg mx-auto relative z-10">
        <div className="text-center mb-12">
          <h1 className="text-4xl md:text-5xl font-display font-bold text-white mb-4">
            Unlock Asset Board
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            One payment. Lifetime access. AI-powered image tagging for all your creative assets.
          </p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-primary bg-primary/5 p-8 flex flex-col relative overflow-hidden"
        >
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-primary to-blue-400" />

          <div className="flex items-center justify-between mb-2">
            <h3 className="text-2xl font-display font-semibold text-white">Lifetime Access</h3>
            <span className="text-xs font-medium bg-primary/20 text-primary px-3 py-1 rounded-full">One-time</span>
          </div>

          <p className="text-muted-foreground mb-6">Everything you need to organize and search your visual library.</p>

          <div className="mb-8">
            <span className="text-6xl font-bold text-white">$49</span>
            <span className="text-muted-foreground ml-2">one-time</span>
          </div>

          <ul className="space-y-4 mb-8 flex-1">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex items-center text-gray-300">
                <CheckCircle2 className="h-5 w-5 text-primary mr-3 shrink-0" />
                {feature}
              </li>
            ))}
          </ul>

          <Button
            size="lg"
            className="w-full text-lg h-14"
            onClick={handleSubscribe}
            disabled={isPending || !PRICE_ID}
          >
            {isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Get Lifetime Access — $49"}
          </Button>

          {!PRICE_ID && (
            <p className="text-center text-xs text-red-400 mt-3">
              Pricing not configured. Please contact support.
            </p>
          )}
        </motion.div>
      </div>
    </div>
  );
}
