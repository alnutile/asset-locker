import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { type Asset } from "@workspace/api-client-react/src/generated/api.schemas";
import { formatBytes } from "@/lib/utils";
import { format } from "date-fns";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Trash2, Loader2, Plus, X, Check } from "lucide-react";
import { useDeleteAsset, useUpdateAsset, useListCollections } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Input } from "./ui/input";

interface AssetDetailModalProps {
  asset: Asset | null;
  onClose: () => void;
}

export default function AssetDetailModal({ asset, onClose }: AssetDetailModalProps) {
  const queryClient = useQueryClient();
  const deleteMut = useDeleteAsset();
  const updateMut = useUpdateAsset();
  const { data: colData } = useListCollections();
  const collections = colData?.collections || [];

  const [localAsset, setLocalAsset] = useState<Asset | null>(asset);
  const [newTag, setNewTag] = useState("");
  const [savedIndicator, setSavedIndicator] = useState(false);

  useEffect(() => {
    setLocalAsset(asset);
  }, [asset?.id]);

  if (!localAsset) return null;

  const showSaved = () => {
    setSavedIndicator(true);
    setTimeout(() => setSavedIndicator(false), 1800);
  };

  const handleDelete = () => {
    if (confirm("Delete this asset permanently?")) {
      deleteMut.mutate(
        { id: localAsset.id },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/assets"] });
            onClose();
          },
        }
      );
    }
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const tag = newTag.trim().toLowerCase();
    if (!tag || localAsset.userTags.includes(tag)) return;

    const nextTags = [...localAsset.userTags, tag];
    updateMut.mutate(
      { id: localAsset.id, data: { userTags: nextTags } },
      {
        onSuccess: (updated) => {
          setNewTag("");
          setLocalAsset((prev) => prev ? { ...prev, userTags: updated.userTags ?? nextTags } : prev);
          queryClient.invalidateQueries({ queryKey: ["/api/assets"] });
          showSaved();
        },
      }
    );
  };

  const handleRemoveTag = (tagToRemove: string) => {
    const nextTags = localAsset.userTags.filter((t) => t !== tagToRemove);
    updateMut.mutate(
      { id: localAsset.id, data: { userTags: nextTags } },
      {
        onSuccess: (updated) => {
          setLocalAsset((prev) => prev ? { ...prev, userTags: updated.userTags ?? nextTags } : prev);
          queryClient.invalidateQueries({ queryKey: ["/api/assets"] });
          showSaved();
        },
      }
    );
  };

  const handleCollectionChange = (collectionId: string | null) => {
    setLocalAsset((prev) => prev ? { ...prev, collectionId: collectionId ?? null } : prev);
    updateMut.mutate(
      { id: localAsset.id, data: { collectionId } },
      {
        onSuccess: (updated) => {
          setLocalAsset((prev) => prev ? { ...prev, collectionId: updated.collectionId ?? null } : prev);
          queryClient.invalidateQueries({ queryKey: ["/api/assets"] });
          showSaved();
        },
        onError: () => {
          setLocalAsset((prev) => prev ? { ...prev, collectionId: asset?.collectionId ?? null } : prev);
        },
      }
    );
  };

  const imgUrl = `/api/storage${localAsset.objectPath}`;

  return (
    <Dialog open={!!asset} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden flex flex-col md:flex-row bg-background/95 border-white/10 gap-0">
        <DialogTitle className="sr-only">Asset Details</DialogTitle>

        {/* Left: Image Viewer */}
        <div className="flex-1 bg-black/50 flex items-center justify-center p-4 md:p-8 min-h-[300px]">
          <img
            src={imgUrl}
            alt={localAsset.filename}
            className="max-w-full max-h-[70vh] object-contain rounded-md shadow-2xl"
          />
        </div>

        {/* Right: Meta Panel */}
        <div className="w-full md:w-80 bg-card p-6 flex flex-col max-h-[80vh] overflow-y-auto border-l border-white/5">
          <div className="mb-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium text-white truncate mb-1 flex-1" title={localAsset.filename}>
                {localAsset.filename}
              </h3>
              {savedIndicator && (
                <span className="flex items-center gap-1 text-xs text-green-400 ml-2 shrink-0">
                  <Check className="w-3 h-3" /> Saved
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span>{formatBytes(localAsset.sizeBytes)}</span>
              <span>•</span>
              <span>{format(new Date(localAsset.createdAt), "MMM d, yyyy")}</span>
            </div>
          </div>

          <div className="space-y-6 flex-1">
            {/* AI Tags */}
            <div>
              <div className="flex justify-between items-center mb-3">
                <h4 className="text-sm font-semibold text-gray-300">AI Tags</h4>
                {localAsset.aiTagsStatus === "processing" || localAsset.aiTagsStatus === "pending" ? (
                  <Badge variant="outline" className="text-xs bg-transparent border-white/10">
                    <Loader2 className="w-3 h-3 animate-spin mr-1" /> Processing
                  </Badge>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {localAsset.aiTags.length > 0 ? (
                  localAsset.aiTags.map((tag) => (
                    <Badge key={tag} variant="ai">{tag}</Badge>
                  ))
                ) : (
                  <span className="text-sm text-muted-foreground italic">No AI tags generated.</span>
                )}
              </div>
            </div>

            {/* Custom Tags */}
            <div>
              <h4 className="text-sm font-semibold text-gray-300 mb-3">Your Tags</h4>
              <div className="flex flex-wrap gap-1.5 mb-3">
                {localAsset.userTags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="pl-2 pr-1 py-1">
                    {tag}
                    <button
                      onClick={() => handleRemoveTag(tag)}
                      className="ml-1 hover:bg-white/20 rounded-full p-0.5"
                      disabled={updateMut.isPending}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                ))}
              </div>
              <form onSubmit={handleAddTag} className="flex gap-2">
                <Input
                  placeholder="Add a tag..."
                  className="h-8 text-xs bg-background"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  disabled={updateMut.isPending}
                />
                <Button type="submit" size="sm" variant="secondary" className="h-8 px-2" disabled={updateMut.isPending}>
                  {updateMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                </Button>
              </form>
            </div>

            {/* Collection */}
            <div>
              <h4 className="text-sm font-semibold text-gray-300 mb-3">Collection</h4>
              {collections.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">No collections yet — create one from the sidebar.</p>
              ) : (
                <select
                  className="w-full h-9 rounded-md border border-white/10 bg-background px-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
                  value={localAsset.collectionId || ""}
                  onChange={(e) => handleCollectionChange(e.target.value || null)}
                  disabled={updateMut.isPending}
                >
                  <option value="">-- None --</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-white/5">
            <Button
              variant="destructive"
              className="w-full"
              onClick={handleDelete}
              disabled={deleteMut.isPending}
            >
              {deleteMut.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
              Delete Asset
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
