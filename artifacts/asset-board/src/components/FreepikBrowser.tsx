import { useState, useEffect, useRef, useCallback } from "react";
import { useListFreepikResources, useImportFreepikResource } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Download, Loader2, Image as ImageIcon, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface FreepikResource {
  id: string;
  title: string;
  thumbnailUrl?: string | null;
  type?: string | null;
  url?: string | null;
}

interface FreepikBrowserProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string | null;
}

export default function FreepikBrowser({ open, onOpenChange, collectionId }: FreepikBrowserProps) {
  const [query, setQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [allResources, setAllResources] = useState<FreepikResource[]>([]);
  const [accumulatedQuery, setAccumulatedQuery] = useState("");
  const [importingId, setImportingId] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const isFetchingMoreRef = useRef(false);

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const importMut = useImportFreepikResource();

  const { data, isLoading, isFetching, isError } = useListFreepikResources(
    { query: query || undefined, page },
    {
      query: {
        queryKey: ["/api/integrations/freepik/resources", query, page],
        enabled: open,
      },
    },
  );

  const meta = data?.meta;
  const hasMore = meta ? page < meta.lastPage : false;
  const isLoadingMore = isFetching && page > 1;
  const isInitialLoading = isLoading && page === 1 && allResources.length === 0;

  useEffect(() => {
    if (data?.resources) {
      const incomingResources = data.resources as FreepikResource[];
      if (page === 1 || accumulatedQuery !== query) {
        setAllResources(incomingResources);
        setAccumulatedQuery(query);
      } else {
        setAllResources((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          const newOnes = incomingResources.filter((r) => !existingIds.has(r.id));
          return [...prev, ...newOnes];
        });
      }
      isFetchingMoreRef.current = false;
    }
  }, [data, page, query, accumulatedQuery]);

  const handleSearch = () => {
    const trimmed = searchInput.trim();
    if (trimmed === query) return;
    setAllResources([]);
    setPage(1);
    setQuery(trimmed);
  };

  const loadNextPage = useCallback(() => {
    if (isFetchingMoreRef.current || !hasMore || isFetching) return;
    isFetchingMoreRef.current = true;
    setPage((p) => p + 1);
  }, [hasMore, isFetching]);

  useEffect(() => {
    if (observerRef.current) {
      observerRef.current.disconnect();
    }

    if (!sentinelRef.current) return;

    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadNextPage();
        }
      },
      { threshold: 0.1 },
    );

    observerRef.current.observe(sentinelRef.current);

    return () => {
      observerRef.current?.disconnect();
    };
  }, [loadNextPage]);

  useEffect(() => {
    if (!open) {
      setAllResources([]);
      setPage(1);
      setQuery("");
      setSearchInput("");
      setAccumulatedQuery("");
      isFetchingMoreRef.current = false;
    }
  }, [open]);

  const handleImport = (resourceId: string, title: string) => {
    setImportingId(resourceId);
    importMut.mutate(
      { data: { resourceId, title, collectionId: collectionId ?? null } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/assets"] });
          toast({
            title: "Imported!",
            description: `"${title}" has been added to your board.`,
          });
          setImportingId(null);
        },
        onError: () => {
          toast({
            title: "Import failed",
            description: "Could not import this resource. It may require a premium Freepik subscription.",
            variant: "destructive",
          });
          setImportingId(null);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-card border-white/10 flex flex-col h-[80vh]">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <span className="text-[#FF6550] font-bold">Fk</span>
            Browse Freepik
          </DialogTitle>
        </DialogHeader>

        <div className="flex gap-2 shrink-0">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search photos, vectors, illustrations…"
              className="pl-9 bg-background/50 border-white/10"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            />
          </div>
          <Button onClick={handleSearch} disabled={isFetching}>
            Search
          </Button>
        </div>

        {collectionId && (
          <p className="text-xs text-muted-foreground shrink-0">
            Imported assets will be added to the active collection.
          </p>
        )}

        <div className="flex-1 overflow-y-auto min-h-0">
          {isInitialLoading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground">
              <AlertCircle className="w-8 h-8" />
              <p className="text-sm">Failed to load resources. Check your API key in Settings.</p>
            </div>
          ) : allResources.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground">
              <ImageIcon className="w-8 h-8 opacity-30" />
              <p className="text-sm">
                {query ? "No results found. Try a different search." : "Search for Freepik resources above."}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 p-1">
                {allResources.map((resource) => (
                  <div
                    key={resource.id}
                    className="group relative rounded-xl overflow-hidden bg-background/50 border border-white/5 aspect-square"
                  >
                    {resource.thumbnailUrl ? (
                      <img
                        src={resource.thumbnailUrl}
                        alt={resource.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <ImageIcon className="w-8 h-8 text-muted-foreground opacity-30" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-2">
                      <p className="text-xs text-white text-center line-clamp-2 font-medium">
                        {resource.title}
                      </p>
                      <Button
                        size="sm"
                        className="h-7 text-xs rounded-full"
                        disabled={importingId === resource.id}
                        onClick={() => handleImport(resource.id, resource.title)}
                      >
                        {importingId === resource.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <>
                            <Download className="w-3 h-3 mr-1" /> Import
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div ref={sentinelRef} className="flex items-center justify-center py-6">
                {isLoadingMore ? (
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                ) : !hasMore && allResources.length > 0 ? (
                  <p className="text-xs text-muted-foreground">All results loaded</p>
                ) : null}
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
