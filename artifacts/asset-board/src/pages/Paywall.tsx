import { useState } from "react";
import {
  useCreateCheckoutSession,
  useGetBillingPlans,
  useGetLifetimeSlots,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";

const FEATURES = [
  "Unlimited image uploads",
  "Automatic AI vision tagging",
  "Custom collections",
  "Lightning fast global search",
];

export default function Paywall() {
  const [checkingOut, setCheckingOut] = useState(false);

  const { mutate: createCheckout } = useCreateCheckoutSession();

  const { data: plans, isLoading: plansLoading } = useGetBillingPlans();
  const { data: slots, isLoading: slotsLoading } = useGetLifetimeSlots({
    query: { refetchOnMount: true, staleTime: 0 },
  });

  const handleCheckout = (priceId: string | null | undefined) => {
    if (!priceId) return;
    setCheckingOut(true);
    createCheckout(
      { data: { priceId } },
      {
        onSuccess: (res) => {
          window.location.href = res.url;
        },
        onError: () => {
          setCheckingOut(false);
        },
      }
    );
  };

  const handleLogout = () => {
    window.location.href = "/api/logout";
  };

  const handleManageBilling = async () => {
    try {
      const res = await fetch("/api/billing/portal", { method: "POST", credentials: "include" });
      if (res.ok) {
        const { url } = await res.json();
        window.location.href = url;
      }
    } catch {
      // ignore
    }
  };

  const isLoading = plansLoading || slotsLoading;
  const total = slots?.total ?? 100;
  const sold = slots?.sold ?? 0;
  const spotsLeft = total - sold;
  const isSoldOut = slots ? !slots.available : false;

  return (
    <div className="min-h-screen bg-background relative py-20 px-4">
      <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={handleManageBilling} className="text-muted-foreground hover:text-white text-xs">
          Already subscribed?
        </Button>
        <Button variant="ghost" size="sm" onClick={handleLogout}>Sign out</Button>
      </div>

      <div className="max-w-3xl mx-auto relative z-10">
        <div className="text-center mb-12">
          <h1 className="text-4xl md:text-5xl font-display font-bold text-white mb-4">
            Unlock Asset Board
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            AI-powered image tagging for all your creative assets.
          </p>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="max-w-md mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl border border-primary bg-primary/5 p-8 flex flex-col relative overflow-hidden"
            >
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-primary to-blue-400" />

              {isSoldOut && (
                <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-10 rounded-3xl">
                  <span className="text-2xl font-bold text-muted-foreground border border-muted-foreground/30 px-6 py-2 rounded-full">
                    Sold Out
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between mb-2">
                <h3 className="text-2xl font-display font-semibold text-white">Lifetime Access</h3>
                <span className="text-xs font-medium bg-primary/20 text-primary px-3 py-1 rounded-full">One-time</span>
              </div>

              {!isSoldOut && (
                <p className="text-sm font-medium text-amber-400 mb-1">
                  {spotsLeft} of {total} spots left
                </p>
              )}

              <p className="text-muted-foreground mb-6 text-sm">Pay once, use forever. No recurring charges.</p>

              <div className="mb-8">
                <span className="text-5xl font-bold text-white">$49</span>
                <span className="text-muted-foreground ml-2">one-time</span>
              </div>

              <ul className="space-y-3 mb-8 flex-1">
                {FEATURES.map((feature) => (
                  <li key={feature} className="flex items-center text-gray-300 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-primary mr-3 shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>

              <Button
                size="lg"
                className="w-full text-base h-12"
                onClick={() => handleCheckout(plans?.lifetimePriceId)}
                disabled={isSoldOut || checkingOut || !plans?.lifetimePriceId}
              >
                {checkingOut
                  ? <Loader2 className="h-5 w-5 animate-spin" />
                  : isSoldOut
                    ? "Sold Out"
                    : "Get Lifetime Access — $49"}
              </Button>

              {!plans?.lifetimePriceId && !isLoading && (
                <p className="text-center text-xs text-red-400 mt-3">
                  Pricing not configured. Please contact support.
                </p>
              )}
            </motion.div>
          </div>
        )}
      </div>
    </div>
  );
}
