import { useGetCurrentAuthUser } from "@workspace/api-client-react";
import Landing from "@/pages/Landing";
import { Loader2 } from "lucide-react";

export default function AuthBoundary({ children }: { children: React.ReactNode }) {
  const { data, isLoading } = useGetCurrentAuthUser();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!data?.user) {
    return <Landing />;
  }

  return <>{children}</>;
}
