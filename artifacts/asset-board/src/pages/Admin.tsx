import { useEffect, useState } from "react";
import { Loader2, BarChart3, Users, Zap, DollarSign, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";

interface UsageSummary {
  totalCalls: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCostUsdCents: number;
  totalCostUsd: string;
}

interface UserUsage {
  userId: string;
  userName: string | null;
  userEmail: string | null;
  callCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  totalCostUsdCents: number;
  totalCostUsd: string;
  successCount: number;
  failedCount: number;
  lastCallAt: string | null;
}

interface RecentLog {
  id: string;
  userId: string;
  userName: string | null;
  assetId: string | null;
  assetFilename: string | null;
  model: string;
  operation: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: string;
  status: string;
  createdAt: string;
}

interface UsageData {
  summary: UsageSummary;
  perUser: UserUsage[];
  recentLogs: RecentLog[];
}

export default function Admin() {
  const [data, setData] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, setLocation] = useLocation();

  useEffect(() => {
    fetch("/api/admin/usage", { credentials: "include" })
      .then((r) => {
        if (r.status === 403 || r.status === 401) {
          setForbidden(true);
          setLoading(false);
          return null;
        }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (d) {
          setData(d);
          setLoading(false);
        }
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground">
        <h1 className="text-6xl font-bold mb-4">403</h1>
        <p className="text-muted-foreground mb-6">You don't have access to this page.</p>
        <Button onClick={() => setLocation("/")}>Go home</Button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground">
        <p className="text-red-400 mb-4">Failed to load usage data: {error}</p>
        <Button onClick={() => window.location.reload()}>Retry</Button>
      </div>
    );
  }

  const s = data?.summary;

  return (
    <div className="min-h-screen bg-background text-foreground p-6 lg:p-10">
      <div className="max-w-6xl mx-auto">

        <div className="flex items-center gap-4 mb-8">
          <Button variant="ghost" size="icon" onClick={() => setLocation("/")} className="rounded-full">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-white">Usage Dashboard</h1>
            <p className="text-sm text-muted-foreground">AI API costs and activity</p>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard icon={<Zap className="w-5 h-5" />} label="Total API Calls" value={String(s?.totalCalls ?? 0)} />
          <StatCard icon={<BarChart3 className="w-5 h-5" />} label="Total Tokens" value={fmtNum(s?.totalTokens ?? 0)} />
          <StatCard icon={<Users className="w-5 h-5" />} label="Active Users" value={String(data?.perUser.length ?? 0)} />
          <StatCard
            icon={<DollarSign className="w-5 h-5" />}
            label="Total AI Cost"
            value={`$${Number(s?.totalCostUsd ?? 0).toFixed(4)}`}
            sub="gpt-4o-mini"
            highlight
          />
        </div>

        {/* Per-User Breakdown */}
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Per-User Breakdown</h2>
          <div className="rounded-xl border border-white/5 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-card/80">
                <tr className="text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium text-right">Calls</th>
                  <th className="px-4 py-3 font-medium text-right">Tokens</th>
                  <th className="px-4 py-3 font-medium text-right">Cost (USD)</th>
                  <th className="px-4 py-3 font-medium text-right">Success / Fail</th>
                  <th className="px-4 py-3 font-medium text-right">Last Call</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {(data?.perUser ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground italic">
                      No usage data yet — upload an image to see data appear here.
                    </td>
                  </tr>
                ) : (
                  (data?.perUser ?? []).map((u) => (
                    <tr key={u.userId} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="font-medium text-white">{u.userName ?? "Unknown"}</div>
                        <div className="text-xs text-muted-foreground">{u.userEmail ?? u.userId}</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{u.callCount}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{fmtNum(u.totalTokens)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-primary font-mono">${Number(u.totalCostUsd).toFixed(6)}</td>
                      <td className="px-4 py-3 text-right">
                        <span className="text-green-400">{u.successCount}</span>
                        <span className="text-muted-foreground mx-1">/</span>
                        <span className={u.failedCount > 0 ? "text-red-400" : "text-muted-foreground"}>{u.failedCount}</span>
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                        {u.lastCallAt ? new Date(u.lastCallAt).toLocaleDateString() : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Logs */}
        <section>
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Recent Calls (last 50)</h2>
          <div className="rounded-xl border border-white/5 overflow-hidden overflow-x-auto">
            <table className="w-full text-xs whitespace-nowrap">
              <thead className="bg-card/80">
                <tr className="text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Asset</th>
                  <th className="px-4 py-3 font-medium">Model</th>
                  <th className="px-4 py-3 font-medium text-right">In / Out tokens</th>
                  <th className="px-4 py-3 font-medium text-right">Cost</th>
                  <th className="px-4 py-3 font-medium text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {(data?.recentLogs ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground italic">No logs yet.</td>
                  </tr>
                ) : (
                  (data?.recentLogs ?? []).map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2 text-muted-foreground">{new Date(log.createdAt).toLocaleString()}</td>
                      <td className="px-4 py-2">{log.userName ?? log.userId}</td>
                      <td className="px-4 py-2 text-muted-foreground max-w-[160px] truncate">{log.assetFilename ?? log.assetId ?? "—"}</td>
                      <td className="px-4 py-2 font-mono text-blue-400">{log.model}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{log.inputTokens} / {log.outputTokens}</td>
                      <td className="px-4 py-2 text-right font-mono text-primary">${log.estimatedCostUsd}</td>
                      <td className="px-4 py-2 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                          log.status === "success"
                            ? "bg-green-500/10 text-green-400"
                            : "bg-red-500/10 text-red-400"
                        }`}>
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function StatCard({
  icon, label, value, sub, highlight,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <div className={`rounded-xl border p-4 ${highlight ? "border-primary/30 bg-primary/5" : "border-white/5 bg-card"}`}>
      <div className={`mb-3 ${highlight ? "text-primary" : "text-muted-foreground"}`}>{icon}</div>
      <div className={`text-xl font-bold tabular-nums ${highlight ? "text-primary" : "text-white"}`}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
      <div className="text-xs text-muted-foreground mt-1">{label}</div>
    </div>
  );
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}
