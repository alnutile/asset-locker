import { useEffect, useState } from "react";
import { useGetBillingStatus } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Paywall from "@/pages/Paywall";
import { Loader2, CheckCircle2 } from "lucide-react";

export default function BillingBoundary({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  // Capture at mount time only — window.location.search changes after replaceState
  const [wasCheckoutSuccess] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("checkout") === "success",
  );

  const { data: billing, isLoading, refetch } = useGetBillingStatus({
    query: {
      retry: false,
      staleTime: wasCheckoutSuccess ? 0 : 30_000,
    },
  });

  // On checkout success: clean the URL once, then poll every 3 s until confirmed
  useEffect(() => {
    if (!wasCheckoutSuccess) return;

    // Remove ?checkout=success from URL immediately (cosmetic)
    const url = new URL(window.location.href);
    url.searchParams.delete("checkout");
    window.history.replaceState({}, "", url.pathname + (url.search || ""));

    // Bust any cached billing status and refetch right away
    queryClient.invalidateQueries({ queryKey: ["/api/billing/status"] });
    refetch();
  }, []);

  // Keep polling while we're waiting for payment confirmation
  useEffect(() => {
    if (!wasCheckoutSuccess || billing?.hasActiveSubscription) return;

    const interval = setInterval(() => {
      refetch();
    }, 3_000);

    return () => clearInterval(interval);
  }, [wasCheckoutSuccess, billing?.hasActiveSubscription, refetch]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (wasCheckoutSuccess && !billing?.hasActiveSubscription) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <CheckCircle2 className="h-12 w-12 text-primary mx-auto mb-4 animate-pulse" />
          <p className="text-white font-medium">Confirming your payment...</p>
          <p className="text-muted-foreground text-sm mt-2">This will only take a moment.</p>
        </div>
      </div>
    );
  }

  if (!billing?.hasActiveSubscription) {
    return <Paywall />;
  }

  return <>{children}</>;
}
