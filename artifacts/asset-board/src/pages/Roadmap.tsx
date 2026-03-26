import { useState } from "react";
import { useLocation } from "wouter";
import { useGetCurrentAuthUser } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, ArrowLeft, ThumbsUp, ThumbsDown, Pencil, Trash2, Plus, Rocket, Target, Lightbulb } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const ADMIN_IDS = (import.meta.env.VITE_ADMIN_USER_IDS ?? "")
  .split(",")
  .map((s: string) => s.trim())
  .filter(Boolean);

type Status = "in_progress" | "planned" | "idea";
type Vote = "up" | "down" | null;

interface RoadmapItem {
  id: string;
  title: string;
  description: string | null;
  status: Status;
  displayOrder: number;
  voteUp: number;
  voteDown: number;
  myVote: Vote;
  createdAt: string;
  updatedAt: string;
}

const STATUS_CONFIG: Record<Status, { label: string; icon: React.ReactNode; dot: string; border: string; headerBg: string }> = {
  in_progress: {
    label: "In Progress",
    icon: <Rocket className="w-3.5 h-3.5" />,
    dot: "bg-blue-400",
    border: "border-blue-500/20",
    headerBg: "bg-blue-500/10",
  },
  planned: {
    label: "Planned",
    icon: <Target className="w-3.5 h-3.5" />,
    dot: "bg-violet-400",
    border: "border-violet-500/20",
    headerBg: "bg-violet-500/10",
  },
  idea: {
    label: "Idea",
    icon: <Lightbulb className="w-3.5 h-3.5" />,
    dot: "bg-amber-400",
    border: "border-amber-500/20",
    headerBg: "bg-amber-500/10",
  },
};

async function apiFetch(url: string, opts?: RequestInit) {
  const res = await fetch(url, { credentials: "include", ...opts });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export default function Roadmap() {
  const [, setLocation] = useLocation();
  const { data: authData } = useGetCurrentAuthUser();
  const queryClient = useQueryClient();

  const currentUserId = String(authData?.user?.id ?? "");
  const isLoggedIn = !!authData?.user;
  const isAdmin = ADMIN_IDS.length > 0 && ADMIN_IDS.includes(currentUserId);

  const [addOpen, setAddOpen] = useState(false);
  const [editItem, setEditItem] = useState<RoadmapItem | null>(null);
  const [deleteItem, setDeleteItem] = useState<RoadmapItem | null>(null);

  const { data, isLoading } = useQuery<{ items: RoadmapItem[] }>({
    queryKey: ["/api/roadmap"],
    queryFn: () => apiFetch("/api/roadmap"),
    staleTime: 30_000,
  });

  const voteMutation = useMutation({
    mutationFn: ({ id, vote }: { id: string; vote: Vote }) =>
      apiFetch(`/api/roadmap/${id}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vote }),
      }),
    onSuccess: (updated: RoadmapItem) => {
      queryClient.setQueryData<{ items: RoadmapItem[] }>(["/api/roadmap"], (old) => {
        if (!old) return old;
        return { items: old.items.map((it) => (it.id === updated.id ? updated : it)) };
      });
    },
  });

  const createMutation = useMutation({
    mutationFn: (body: { title: string; description: string; status: Status }) =>
      apiFetch("/api/roadmap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: (item: RoadmapItem) => {
      queryClient.setQueryData<{ items: RoadmapItem[] }>(["/api/roadmap"], (old) => ({
        items: [...(old?.items ?? []), item],
      }));
      setAddOpen(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, ...body }: { id: string; title: string; description: string; status: Status }) =>
      apiFetch(`/api/roadmap/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: (updated: RoadmapItem) => {
      queryClient.setQueryData<{ items: RoadmapItem[] }>(["/api/roadmap"], (old) => {
        if (!old) return old;
        return { items: old.items.map((it) => (it.id === updated.id ? updated : it)) };
      });
      setEditItem(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/roadmap/${id}`, { method: "DELETE" }),
    onSuccess: (_: unknown, id: string) => {
      queryClient.setQueryData<{ items: RoadmapItem[] }>(["/api/roadmap"], (old) => {
        if (!old) return old;
        return { items: old.items.filter((it) => it.id !== id) };
      });
      setDeleteItem(null);
    },
  });

  const handleVote = (item: RoadmapItem, vote: "up" | "down") => {
    if (!isLoggedIn) return;
    const newVote: Vote = item.myVote === vote ? null : vote;
    voteMutation.mutate({ id: item.id, vote: newVote });
  };

  const grouped = (["in_progress", "planned", "idea"] as Status[]).map((status) => ({
    status,
    items: (data?.items ?? []).filter((it) => it.status === status),
  }));

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-lg sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setLocation("/")}
            className="rounded-full text-muted-foreground hover:text-white shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="flex-1">
            <h1 className="text-lg font-bold text-white leading-tight">Public Roadmap</h1>
            <p className="text-xs text-muted-foreground">Vote on features that matter most to you</p>
          </div>
          {isAdmin && (
            <Button
              onClick={() => setAddOpen(true)}
              size="sm"
              className="rounded-full shadow-lg shadow-primary/20 shrink-0"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Add item
            </Button>
          )}
        </div>
      </header>

      {/* Body */}
      <main className="max-w-6xl mx-auto px-6 py-10">
        {isLoading ? (
          <div className="flex items-center justify-center h-60">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {grouped.map(({ status, items }) => {
              const cfg = STATUS_CONFIG[status];
              return (
                <div key={status} className="flex flex-col gap-3">
                  {/* Column header */}
                  <div className={`flex items-center justify-between px-3 py-2 rounded-lg border ${cfg.border} ${cfg.headerBg}`}>
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                      {cfg.label}
                    </div>
                    <span className="text-xs text-muted-foreground bg-white/5 px-2 py-0.5 rounded-full">
                      {items.length}
                    </span>
                  </div>

                  {/* Cards */}
                  {items.length === 0 ? (
                    <div className="rounded-xl border border-white/5 bg-card/30 px-4 py-8 text-center text-sm text-muted-foreground italic">
                      Nothing here yet
                    </div>
                  ) : (
                    items.map((item) => (
                      <RoadmapCard
                        key={item.id}
                        item={item}
                        isAdmin={isAdmin}
                        isLoggedIn={isLoggedIn}
                        onVote={handleVote}
                        onEdit={() => setEditItem(item)}
                        onDelete={() => setDeleteItem(item)}
                        voting={voteMutation.isPending && voteMutation.variables?.id === item.id}
                      />
                    ))
                  )}
                </div>
              );
            })}
          </div>
        )}

        {!isLoggedIn && (
          <p className="text-center text-sm text-muted-foreground mt-10">
            <a href="/api/login" className="text-primary hover:underline">Log in</a> to vote on features.
          </p>
        )}
      </main>

      {/* Add dialog */}
      <ItemFormDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSave={(vals) => createMutation.mutate(vals)}
        isPending={createMutation.isPending}
        error={createMutation.error?.message ?? null}
        title="Add Roadmap Item"
      />

      {/* Edit dialog */}
      {editItem && (
        <ItemFormDialog
          open={!!editItem}
          onClose={() => setEditItem(null)}
          onSave={(vals) => updateMutation.mutate({ id: editItem.id, ...vals })}
          isPending={updateMutation.isPending}
          error={updateMutation.error?.message ?? null}
          title="Edit Roadmap Item"
          initial={editItem}
        />
      )}

      {/* Delete confirm dialog */}
      {deleteItem && (
        <Dialog open={!!deleteItem} onOpenChange={() => setDeleteItem(null)}>
          <DialogContent className="max-w-sm bg-card border-white/10">
            <DialogHeader>
              <DialogTitle>Delete item?</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground mt-1">
              "{deleteItem.title}" and all its votes will be permanently removed.
            </p>
            <div className="flex gap-3 justify-end mt-4">
              <Button variant="ghost" onClick={() => setDeleteItem(null)}>Cancel</Button>
              <Button
                variant="destructive"
                onClick={() => deleteMutation.mutate(deleteItem.id)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Delete"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function RoadmapCard({
  item,
  isAdmin,
  isLoggedIn,
  onVote,
  onEdit,
  onDelete,
  voting,
}: {
  item: RoadmapItem;
  isAdmin: boolean;
  isLoggedIn: boolean;
  onVote: (item: RoadmapItem, vote: "up" | "down") => void;
  onEdit: () => void;
  onDelete: () => void;
  voting: boolean;
}) {
  const cfg = STATUS_CONFIG[item.status];

  return (
    <div className="rounded-xl border border-white/5 bg-card p-4 flex flex-col gap-3 hover:border-white/10 transition-colors">
      {/* Top row: badge + admin actions */}
      <div className="flex items-start justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full border ${cfg.border} ${cfg.headerBg} text-white`}>
          {cfg.icon}
          {cfg.label}
        </span>
        {isAdmin && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={onEdit}
              className="p-1 rounded text-muted-foreground hover:text-white transition-colors"
              title="Edit"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onDelete}
              className="p-1 rounded text-muted-foreground hover:text-red-400 transition-colors"
              title="Delete"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      <div>
        <h3 className="font-semibold text-white text-sm leading-snug">{item.title}</h3>
        {item.description && (
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{item.description}</p>
        )}
      </div>

      {/* Vote row */}
      <div className="flex items-center gap-3 mt-auto pt-1">
        <VoteButton
          icon={<ThumbsUp className="w-3.5 h-3.5" />}
          count={item.voteUp}
          active={item.myVote === "up"}
          activeClass="text-primary border-primary/40 bg-primary/10"
          disabled={!isLoggedIn || voting}
          title={isLoggedIn ? "Upvote" : "Log in to vote"}
          onClick={() => onVote(item, "up")}
        />
        <VoteButton
          icon={<ThumbsDown className="w-3.5 h-3.5" />}
          count={item.voteDown}
          active={item.myVote === "down"}
          activeClass="text-red-400 border-red-400/40 bg-red-400/10"
          disabled={!isLoggedIn || voting}
          title={isLoggedIn ? "Downvote" : "Log in to vote"}
          onClick={() => onVote(item, "down")}
        />
      </div>
    </div>
  );
}

function VoteButton({
  icon,
  count,
  active,
  activeClass,
  disabled,
  title,
  onClick,
}: {
  icon: React.ReactNode;
  count: number;
  active: boolean;
  activeClass: string;
  disabled: boolean;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border transition-all
        ${active ? activeClass : "text-muted-foreground border-white/10 hover:text-white hover:border-white/20"}
        ${disabled && !active ? "cursor-not-allowed opacity-50" : "cursor-pointer"}
      `}
    >
      {icon}
      <span className="tabular-nums">{count}</span>
    </button>
  );
}

function ItemFormDialog({
  open,
  onClose,
  onSave,
  isPending,
  error,
  title: dialogTitle,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (vals: { title: string; description: string; status: Status }) => void;
  isPending: boolean;
  error: string | null;
  title: string;
  initial?: RoadmapItem;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [status, setStatus] = useState<Status>(initial?.status ?? "planned");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({ title: title.trim(), description, status });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md bg-card border-white/10">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-2">
          <div>
            <label className="text-xs text-muted-foreground mb-1.5 block">Title *</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Feature or improvement name"
              className="bg-background/50 border-white/10"
              required
              autoFocus
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1.5 block">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional — a bit more context..."
              rows={3}
              className="w-full rounded-md border border-white/10 bg-background/50 px-3 py-2 text-sm text-white placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1.5 block">Status</label>
            <div className="flex gap-2">
              {(["in_progress", "planned", "idea"] as Status[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  className={`flex-1 text-xs py-1.5 rounded-lg border transition-all ${
                    status === s
                      ? `${STATUS_CONFIG[s].border} ${STATUS_CONFIG[s].headerBg} text-white`
                      : "border-white/10 text-muted-foreground hover:text-white hover:border-white/20"
                  }`}
                >
                  {STATUS_CONFIG[s].label}
                </button>
              ))}
            </div>
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex gap-3 justify-end pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending || !title.trim()}>
              {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
