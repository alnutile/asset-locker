import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { UploadCloud, X, FileImage, Loader2 } from "lucide-react";
import { Button } from "./ui/button";
import { useRequestUploadUrl, useCreateAsset } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { formatBytes } from "@/lib/utils";

interface UploaderProps {
  collectionId: string | null;
  collectionName: string | null;
  onComplete: () => void;
}

interface UploadTask {
  id: string;
  file: File;
  progress: number;
  status: 'pending' | 'uploading' | 'registering' | 'done' | 'error';
  error?: string;
}

export default function Uploader({ collectionId, collectionName, onComplete }: UploaderProps) {
  const [tasks, setTasks] = useState<UploadTask[]>([]);
  const [collectionDismissed, setCollectionDismissed] = useState(false);
  const queryClient = useQueryClient();
  const reqUrlMut = useRequestUploadUrl();
  const createAssetMut = useCreateAsset();

  const effectiveCollectionId = collectionDismissed ? null : collectionId;

  const processUpload = async (task: UploadTask) => {
    try {
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: 'uploading', progress: 10 } : t));
      
      // 1. Get presigned URL
      const { uploadURL, objectPath } = await reqUrlMut.mutateAsync({
        data: { name: task.file.name, size: task.file.size, contentType: task.file.type }
      });

      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, progress: 30 } : t));

      // 2. Upload to GCS via PUT
      const response = await fetch(uploadURL, {
        method: 'PUT',
        body: task.file,
        headers: { 'Content-Type': task.file.type }
      });

      if (!response.ok) throw new Error('Failed to upload file to storage');

      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: 'registering', progress: 80 } : t));

      // 3. Register asset in DB
      await createAssetMut.mutateAsync({
        data: {
          objectPath,
          filename: task.file.name,
          contentType: task.file.type,
          sizeBytes: task.file.size,
          collectionId: effectiveCollectionId
        }
      });

      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: 'done', progress: 100 } : t));
    } catch (error: any) {
      console.error("Upload error:", error);
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: 'error', error: error.message } : t));
    } finally {
      queryClient.invalidateQueries({ queryKey: ['/api/assets'] });
    }
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const newTasks = acceptedFiles.map(file => ({
      id: Math.random().toString(36).substring(7),
      file,
      progress: 0,
      status: 'pending' as const
    }));
    
    setTasks(prev => [...prev, ...newTasks]);
    newTasks.forEach(processUpload);
  }, [effectiveCollectionId]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop,
    accept: { 'image/*': [] }
  });

  const allDone = tasks.length > 0 && tasks.every(t => t.status === 'done' || t.status === 'error');

  return (
    <div className="flex flex-col gap-6">
      {collectionId && collectionName && !collectionDismissed && (
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-sm text-white">
            Adding to: <span className="font-medium">{collectionName}</span>
            <button
              onClick={() => setCollectionDismissed(true)}
              className="ml-1 text-muted-foreground hover:text-white transition-colors"
              aria-label="Remove collection"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
        </div>
      )}

      <div 
        {...getRootProps()} 
        className={`border-2 border-dashed rounded-2xl p-12 text-center transition-all cursor-pointer ${
          isDragActive ? 'border-primary bg-primary/5 scale-[1.02]' : 'border-border hover:border-primary/50 hover:bg-white/5'
        }`}
      >
        <input {...getInputProps()} />
        <UploadCloud className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
        <p className="text-lg font-medium text-white mb-2">Drag & drop images here</p>
        <p className="text-sm text-muted-foreground">or click to browse files</p>
      </div>

      {tasks.length > 0 && (
        <div className="space-y-3 max-h-[40vh] overflow-y-auto no-scrollbar">
          {tasks.map(task => (
            <div key={task.id} className="bg-white/5 border border-white/10 rounded-xl p-3 flex items-center gap-4">
              <div className="bg-card p-2 rounded-lg shrink-0">
                <FileImage className="w-6 h-6 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-center mb-1">
                  <p className="text-sm font-medium text-white truncate">{task.file.name}</p>
                  <span className="text-xs text-muted-foreground">{formatBytes(task.file.size)}</span>
                </div>
                <div className="h-1.5 bg-background rounded-full overflow-hidden">
                  <div 
                    className={`h-full transition-all duration-300 ${task.status === 'error' ? 'bg-destructive' : 'bg-primary'}`}
                    style={{ width: `${task.progress}%` }}
                  />
                </div>
                <p className="text-xs mt-1 text-muted-foreground flex items-center gap-2">
                  {task.status === 'pending' && 'Waiting...'}
                  {task.status === 'uploading' && <><Loader2 className="w-3 h-3 animate-spin" /> Uploading...</>}
                  {task.status === 'registering' && <><Loader2 className="w-3 h-3 animate-spin" /> AI Processing...</>}
                  {task.status === 'done' && <span className="text-green-400">Complete</span>}
                  {task.status === 'error' && <span className="text-destructive">{task.error}</span>}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={onComplete} variant={allDone ? 'default' : 'ghost'}>
          {allDone ? 'Close' : 'Cancel'}
        </Button>
      </div>
    </div>
  );
}
