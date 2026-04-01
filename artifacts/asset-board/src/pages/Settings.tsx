import { useState } from "react";
import { useLocation } from "wouter";
import { useListIntegrations, useUpsertIntegration, useDeleteIntegration } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Plug, CheckCircle2, XCircle, ExternalLink, Eye, EyeOff, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Settings() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      <aside className="w-56 border-r border-border bg-card flex flex-col shrink-0">
        <div className="p-4 border-b border-border">
          <button
            onClick={() => setLocation("/")}
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Board
          </button>
        </div>
        <nav className="p-2">
          <div className="px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
            Settings
          </div>
          <button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium bg-primary/10 text-primary">
            <Plug className="w-4 h-4" />
            Integrations
          </button>
        </nav>
      </aside>

      <main className="flex-1 overflow-y-auto p-8">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-2xl font-display font-bold text-white mb-1">Integrations</h1>
          <p className="text-muted-foreground mb-8">
            Connect third-party services to pull assets directly into your board.
          </p>

          <FreepikIntegrationCard queryClient={queryClient} toast={toast} />
        </div>
      </main>
    </div>
  );
}

interface CardProps {
  queryClient: ReturnType<typeof useQueryClient>;
  toast: ReturnType<typeof useToast>["toast"];
}

function FreepikIntegrationCard({ queryClient, toast }: CardProps) {
  const { data, isLoading } = useListIntegrations();
  const upsertMut = useUpsertIntegration();
  const deleteMut = useDeleteIntegration();

  const integrations = data?.integrations ?? [];
  const freepikIntegration = integrations.find((i) => i.provider === "freepik");
  const isConnected = !!freepikIntegration?.enabled;

  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const handleSave = () => {
    if (!apiKey.trim()) return;
    upsertMut.mutate(
      { data: { provider: "freepik", apiKey: apiKey.trim() } },
      {
        onSuccess: () => {
          setApiKey("");
          setIsUpdating(false);
          queryClient.invalidateQueries({ queryKey: ["/api/integrations"] });
          toast({ title: isConnected ? "API key updated" : "Freepik connected", description: "Your API key has been saved." });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to save API key.", variant: "destructive" });
        },
      },
    );
  };

  const handleDisconnect = () => {
    if (!confirm("Disconnect Freepik? You can reconnect at any time.")) return;
    deleteMut.mutate(
      { provider: "freepik" },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/integrations"] });
          toast({ title: "Freepik disconnected" });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to disconnect.", variant: "destructive" });
        },
      },
    );
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-6">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#FF6550]/10 rounded-xl flex items-center justify-center shrink-0">
            <span className="text-[#FF6550] font-bold text-sm">Fk</span>
          </div>
          <div>
            <h3 className="font-semibold text-white">Freepik</h3>
            <p className="text-xs text-muted-foreground">Photos, vectors &amp; illustrations</p>
          </div>
        </div>
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
        ) : isConnected ? (
          <span className="flex items-center gap-1.5 text-xs text-green-400 bg-green-400/10 px-2.5 py-1 rounded-full">
            <CheckCircle2 className="w-3.5 h-3.5" /> Connected
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground bg-white/5 px-2.5 py-1 rounded-full">
            <XCircle className="w-3.5 h-3.5" /> Not connected
          </span>
        )}
      </div>

      <p className="text-sm text-muted-foreground mb-5">
        Browse and import Freepik resources directly into your asset board using your API key.{" "}
        <a
          href="https://www.freepik.com/api"
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary hover:underline inline-flex items-center gap-1"
        >
          Get your API key <ExternalLink className="w-3 h-3" />
        </a>
      </p>

      {isConnected && !isUpdating ? (
        <div className="flex items-center justify-between bg-background/50 border border-white/5 rounded-xl p-4">
          <p className="text-sm text-muted-foreground">API key saved securely.</p>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsUpdating(true)}
              className="text-muted-foreground hover:text-white"
            >
              Update Key
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDisconnect}
              disabled={deleteMut.isPending}
              className="text-red-400 hover:text-red-300 hover:bg-red-400/10"
            >
              {deleteMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Disconnect"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                type={showKey ? "text" : "password"}
                placeholder={isUpdating ? "Enter new API key" : "Paste your Freepik API key"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSave()}
                className="pr-10 bg-background/50 border-white/10"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white transition-colors"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <Button
              onClick={handleSave}
              disabled={!apiKey.trim() || upsertMut.isPending}
            >
              {upsertMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : isUpdating ? "Save" : "Connect"}
            </Button>
            {isUpdating && (
              <Button variant="ghost" onClick={() => { setIsUpdating(false); setApiKey(""); }}>
                Cancel
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
