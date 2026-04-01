import { useState } from "react";
import { useLocation } from "wouter";
import Sidebar from "@/components/Sidebar";
import { useListAssets, useGetCurrentAuthUser } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Upload, LogOut, Image as ImageIcon, BarChart3, Map, Layers } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogHeader } from "@/components/ui/dialog";
import Uploader from "@/components/Uploader";
import AssetCard from "@/components/AssetCard";
import AssetDetailModal from "@/components/AssetDetailModal";
import FreepikBrowser from "@/components/FreepikBrowser";
import { type Asset } from "@workspace/api-client-react/src/generated/api.schemas";
import { useListIntegrations } from "@workspace/api-client-react";

const ADMIN_IDS = (import.meta.env.VITE_ADMIN_USER_IDS ?? "")
  .split(",")
  .map((s: string) => s.trim())
  .filter(Boolean);

export default function Board() {
  const { data: authData } = useGetCurrentAuthUser();
  const [, setLocation] = useLocation();
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [activeCollectionName, setActiveCollectionName] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const handleSelectCollection = (collection: { id: string; name: string } | null) => {
    setActiveCollectionId(collection?.id ?? null);
    setActiveCollectionName(collection?.name ?? null);
  };
  
  const { data: assetsData, isLoading } = useListAssets(
    {
      ...(activeCollectionId ? { collectionId: activeCollectionId } : {}),
      ...(searchQuery ? { search: searchQuery } : {}),
    },
    {
      query: {
        queryKey: ["/api/assets", activeCollectionId, searchQuery],
      },
    }
  );

  const assets = assetsData?.assets || [];

  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isFreepikOpen, setIsFreepikOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);

  const { data: integrationsData } = useListIntegrations();
  const hasFreepik = integrationsData?.integrations?.some(
    (i) => i.provider === "freepik" && i.enabled,
  );

  const currentUserId = String(authData?.user?.id ?? "");
  const isAdmin = ADMIN_IDS.length > 0 && ADMIN_IDS.includes(currentUserId);

  const handleLogout = () => {
    window.location.href = "/api/logout";
  };

  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      <Sidebar 
        activeCollectionId={activeCollectionId} 
        onSelectCollection={handleSelectCollection} 
      />

      <div className="flex-1 flex flex-col h-full min-w-0">
        {/* Header */}
        <header className="h-16 border-b border-border bg-card/50 backdrop-blur-lg flex items-center justify-between px-6 z-10 shrink-0">
          <div className="flex-1 max-w-xl relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input 
              placeholder="Search by tags..." 
              className="pl-9 bg-background/50 border-white/5 w-full rounded-full"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-4 ml-4">
            {hasFreepik && (
              <Button
                variant="ghost"
                onClick={() => setIsFreepikOpen(true)}
                className="rounded-full text-muted-foreground hover:text-white border border-white/10 hover:border-white/20"
              >
                <Layers className="w-4 h-4 mr-2" />
                Browse Freepik
              </Button>
            )}
            <Button onClick={() => setIsUploadOpen(true)} className="rounded-full shadow-lg shadow-primary/20">
              <Upload className="w-4 h-4 mr-2" />
              Upload Assets
            </Button>
            
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation("/roadmap")}
              className="rounded-full text-muted-foreground hover:text-white"
              title="Public Roadmap"
            >
              <Map className="w-4 h-4" />
            </Button>

            {isAdmin && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setLocation("/admin")}
                className="rounded-full text-muted-foreground hover:text-white"
                title="Usage Dashboard"
              >
                <BarChart3 className="w-4 h-4" />
              </Button>
            )}

            <div className="w-px h-6 bg-border mx-2" />
            
            <div className="flex items-center gap-3">
              {authData?.user?.profileImageUrl && (
                <img src={authData.user.profileImageUrl} alt="Profile" className="w-8 h-8 rounded-full border border-white/10" />
              )}
              <Button variant="ghost" size="icon" onClick={handleLogout} className="rounded-full text-muted-foreground hover:text-white">
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-8">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="animate-pulse flex flex-col items-center gap-4 text-muted-foreground">
                <ImageIcon className="w-8 h-8 opacity-20" />
                <span>Loading assets...</span>
              </div>
            </div>
          ) : assets.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center max-w-sm mx-auto">
              <div className="w-20 h-20 bg-card rounded-3xl flex items-center justify-center border border-white/5 shadow-2xl mb-6">
                <ImageIcon className="w-8 h-8 text-primary/50" />
              </div>
              <h3 className="text-xl font-display font-semibold text-white mb-2">No assets found</h3>
              <p className="text-muted-foreground mb-8">
                {searchQuery 
                  ? "Try adjusting your search terms or clearing the filter." 
                  : "Upload some images to start building your mood board. AI will automatically tag them for you."}
              </p>
              {!searchQuery && (
                <Button size="lg" onClick={() => setIsUploadOpen(true)}>
                  Upload First Image
                </Button>
              )}
            </div>
          ) : (
            <div className="masonry-grid">
              {assets.map(asset => (
                <AssetCard key={asset.id} asset={asset} onClick={() => setSelectedAsset(asset)} />
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
        <DialogContent className="max-w-2xl bg-card border-white/10">
          <DialogHeader>
            <DialogTitle>Upload Assets</DialogTitle>
          </DialogHeader>
          <div className="mt-4">
            <Uploader 
              collectionId={activeCollectionId}
              collectionName={activeCollectionName}
              onComplete={() => setIsUploadOpen(false)} 
            />
          </div>
        </DialogContent>
      </Dialog>

      <AssetDetailModal 
        asset={selectedAsset} 
        onClose={() => setSelectedAsset(null)} 
      />

      <FreepikBrowser
        open={isFreepikOpen}
        onOpenChange={setIsFreepikOpen}
        collectionId={activeCollectionId}
      />
    </div>
  );
}
