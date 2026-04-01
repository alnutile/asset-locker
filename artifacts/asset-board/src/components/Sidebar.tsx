import { useListCollections, useCreateCollection, useDeleteCollection, useUpdateCollection } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Folder, Plus, MoreVertical, Trash2, Edit2, LayoutGrid, Settings } from "lucide-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

interface SidebarProps {
  activeCollectionId: string | null;
  onSelectCollection: (collection: { id: string; name: string } | null) => void;
}

export default function Sidebar({ activeCollectionId, onSelectCollection }: SidebarProps) {
  const { data } = useListCollections();
  const collections = data?.collections || [];
  const [, setLocation] = useLocation();
  
  const [isCreating, setIsCreating] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  
  const [editingCollection, setEditingCollection] = useState<{id: string, name: string} | null>(null);
  
  const queryClient = useQueryClient();
  const createMut = useCreateCollection();
  const updateMut = useUpdateCollection();
  const deleteMut = useDeleteCollection();

  const handleCreate = () => {
    if (!newCollectionName.trim()) return;
    createMut.mutate(
      { data: { name: newCollectionName } },
      {
        onSuccess: () => {
          setIsCreating(false);
          setNewCollectionName("");
          queryClient.invalidateQueries({ queryKey: ['/api/collections'] });
        }
      }
    );
  };

  const handleEdit = () => {
    if (!editingCollection || !editingCollection.name.trim()) return;
    updateMut.mutate(
      { id: editingCollection.id, data: { name: editingCollection.name } },
      {
        onSuccess: () => {
          setEditingCollection(null);
          queryClient.invalidateQueries({ queryKey: ['/api/collections'] });
        }
      }
    );
  };

  const handleDelete = (id: string) => {
    if(confirm('Delete this collection?')) {
      deleteMut.mutate(
        { id },
        {
          onSuccess: () => {
            if (activeCollectionId === id) onSelectCollection(null);
            queryClient.invalidateQueries({ queryKey: ['/api/collections'] });
            queryClient.invalidateQueries({ queryKey: ['/api/assets'] });
          }
        }
      );
    }
  };

  return (
    <div className="w-64 border-r border-border bg-card flex flex-col h-full">
      <div className="p-4">
        <h2 className="text-xl font-display font-bold text-white flex items-center">
          Asset Board
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        <button
          onClick={() => onSelectCollection(null)}
          className={`w-full flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
            activeCollectionId === null 
              ? 'bg-primary/10 text-primary' 
              : 'text-muted-foreground hover:bg-white/5 hover:text-white'
          }`}
        >
          <LayoutGrid className="w-4 h-4 mr-3" />
          All Images
        </button>

        <div className="pt-6 pb-2 px-3 flex items-center justify-between group">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Collections
          </span>
          <button 
            onClick={() => setIsCreating(true)}
            className="text-muted-foreground hover:text-white opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {collections.map(c => (
          <div key={c.id} className="flex items-center group relative">
            <button
              onClick={() => onSelectCollection({ id: c.id, name: c.name })}
              className={`flex-1 flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeCollectionId === c.id 
                  ? 'bg-primary/10 text-primary' 
                  : 'text-muted-foreground hover:bg-white/5 hover:text-white'
              }`}
            >
              <Folder className="w-4 h-4 mr-3 opacity-70" />
              <span className="truncate">{c.name}</span>
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="absolute right-2 p-1.5 rounded-md opacity-0 group-hover:opacity-100 hover:bg-white/10 text-muted-foreground hover:text-white transition-all">
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40 border-white/10 bg-card">
                <DropdownMenuItem onClick={() => setEditingCollection(c)} className="text-gray-300 hover:text-white cursor-pointer focus:bg-white/5">
                  <Edit2 className="w-4 h-4 mr-2" /> Rename
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleDelete(c.id)} className="text-red-400 hover:text-red-300 cursor-pointer focus:bg-red-500/10">
                  <Trash2 className="w-4 h-4 mr-2" /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
      </div>

      <div className="shrink-0 p-2 border-t border-border mt-auto">
        <button
          onClick={() => setLocation("/settings")}
          className="w-full flex items-center px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-white/5 hover:text-white transition-colors"
        >
          <Settings className="w-4 h-4 mr-3" />
          Settings
        </button>
      </div>

      {/* Create Dialog */}
      <Dialog open={isCreating} onOpenChange={setIsCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Collection</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Input 
              autoFocus
              placeholder="Collection name" 
              value={newCollectionName}
              onChange={(e) => setNewCollectionName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setIsCreating(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={!newCollectionName.trim() || createMut.isPending}>
              {createMut.isPending ? 'Creating...' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editingCollection} onOpenChange={(open) => !open && setEditingCollection(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename Collection</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Input 
              autoFocus
              value={editingCollection?.name || ""}
              onChange={(e) => setEditingCollection(prev => prev ? {...prev, name: e.target.value} : null)}
              onKeyDown={(e) => e.key === 'Enter' && handleEdit()}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditingCollection(null)}>Cancel</Button>
            <Button onClick={handleEdit} disabled={!editingCollection?.name.trim() || updateMut.isPending}>
              {updateMut.isPending ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
