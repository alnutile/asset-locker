import { useEffect } from "react";
import { useGetBillingStatus } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Paywall from "@/pages/Paywall";
import { Loader2, CheckCircle2 } from "lucide-react";
import { useLocation } from "wouter";

export default function BillingBoundary({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [location, setLocation] = useLocation();

  const isCheckoutSuccess = typeof window !== "undefined"
    && new URLSearchParams(window.location.search).get("checkout") === "success";

  const { data: billing, isLoading, refetch } = useGetBillingStatus({
    query: {
      retry: false,
      staleTime: isCheckoutSuccess ? 0 : 30_000,
      refetchOnWindowFocus: isCheckoutSuccess,
    }
  });

  useEffect(() => {
    if (isCheckoutSuccess) {
      queryClient.invalidateQueries({ queryKey: ["/api/billing/status"] });
      refetch();
      const url = new URL(window.location.href);
      url.searchParams.delete("checkout");
      window.history.replaceState({}, "", url.pathname + (url.search || ""));
    }
  }, [isCheckoutSuccess]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isCheckoutSuccess && !billing?.hasActiveSubscription) {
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
