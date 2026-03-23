import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { type Asset } from "@workspace/api-client-react/src/generated/api.schemas";
import { formatBytes } from "@/lib/utils";
import { format } from "date-fns";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Trash2, Loader2, Plus, X } from "lucide-react";
import { useDeleteAsset, useUpdateAsset, useListCollections } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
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

  const [newTag, setNewTag] = useState("");

  if (!asset) return null;

  const handleDelete = () => {
    if(confirm('Delete this asset permanently?')) {
      deleteMut.mutate(
        { id: asset.id },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['/api/assets'] });
            onClose();
          }
        }
      );
    }
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const tag = newTag.trim().toLowerCase();
    if (!tag || asset.userTags.includes(tag)) return;

    updateMut.mutate(
      { id: asset.id, data: { userTags: [...asset.userTags, tag] } },
      {
        onSuccess: () => {
          setNewTag("");
          queryClient.invalidateQueries({ queryKey: ['/api/assets'] });
          queryClient.invalidateQueries({ queryKey: [`/api/assets/${asset.id}`] });
        }
      }
    );
  };

  const handleRemoveTag = (tagToRemove: string) => {
    updateMut.mutate(
      { id: asset.id, data: { userTags: asset.userTags.filter(t => t !== tagToRemove) } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['/api/assets'] });
          queryClient.invalidateQueries({ queryKey: [`/api/assets/${asset.id}`] });
        }
      }
    );
  };

  const handleCollectionChange = (collectionId: string | null) => {
    updateMut.mutate(
      { id: asset.id, data: { collectionId } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['/api/assets'] });
        }
      }
    );
  };

  const imgUrl = `/api/storage${asset.objectPath}`;

  return (
    <Dialog open={!!asset} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden flex flex-col md:flex-row bg-background/95 border-white/10 gap-0">
        <DialogTitle className="sr-only">Asset Details</DialogTitle>
        
        {/* Left: Image Viewer */}
        <div className="flex-1 bg-black/50 flex items-center justify-center p-4 md:p-8 min-h-[300px]">
          <img 
            src={imgUrl} 
            alt={asset.filename} 
            className="max-w-full max-h-[70vh] object-contain rounded-md shadow-2xl"
          />
        </div>

        {/* Right: Meta Panel */}
        <div className="w-full md:w-80 bg-card p-6 flex flex-col max-h-[80vh] overflow-y-auto border-l border-white/5">
          <div className="mb-6">
            <h3 className="text-lg font-medium text-white truncate mb-1" title={asset.filename}>
              {asset.filename}
            </h3>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span>{formatBytes(asset.sizeBytes)}</span>
              <span>•</span>
              <span>{format(new Date(asset.createdAt), 'MMM d, yyyy')}</span>
            </div>
          </div>

          <div className="space-y-6 flex-1">
            {/* AI Tags */}
            <div>
              <div className="flex justify-between items-center mb-3">
                <h4 className="text-sm font-semibold text-gray-300">AI Tags</h4>
                {asset.aiTagsStatus === 'processing' || asset.aiTagsStatus === 'pending' ? (
                  <Badge variant="outline" className="text-xs bg-transparent border-white/10"><Loader2 className="w-3 h-3 animate-spin mr-1"/> Processing</Badge>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {asset.aiTags.length > 0 ? (
                  asset.aiTags.map(tag => (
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
                {asset.userTags.map(tag => (
                  <Badge key={tag} variant="secondary" className="pl-2 pr-1 py-1">
                    {tag}
                    <button onClick={() => handleRemoveTag(tag)} className="ml-1 hover:bg-white/20 rounded-full p-0.5">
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
                  onChange={e => setNewTag(e.target.value)}
                />
                <Button type="submit" size="sm" variant="secondary" className="h-8 px-2">
                  <Plus className="w-4 h-4" />
                </Button>
              </form>
            </div>

            {/* Collection */}
            <div>
              <h4 className="text-sm font-semibold text-gray-300 mb-3">Collection</h4>
              <select 
                className="w-full h-9 rounded-md border border-white/10 bg-background px-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary"
                value={asset.collectionId || ""}
                onChange={(e) => handleCollectionChange(e.target.value || null)}
                disabled={updateMut.isPending}
              >
                <option value="">-- None --</option>
                {collections.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-white/5">
            <Button variant="destructive" className="w-full" onClick={handleDelete} disabled={deleteMut.isPending}>
              <Trash2 className="w-4 h-4 mr-2" /> Delete Asset
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
