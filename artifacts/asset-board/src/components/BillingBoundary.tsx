import { useGetBillingStatus } from "@workspace/api-client-react";
import Paywall from "@/pages/Paywall";
import { Loader2 } from "lucide-react";

export default function BillingBoundary({ children }: { children: React.ReactNode }) {
  const { data: billing, isLoading } = useGetBillingStatus({
    query: { retry: false }
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!billing?.hasActiveSubscription) {
    return <Paywall />;
  }

  return <>{children}</>;
}
