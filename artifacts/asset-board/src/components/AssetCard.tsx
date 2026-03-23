import { type Asset } from "@workspace/api-client-react/src/generated/api.schemas";
import { Badge } from "./ui/badge";
import { Loader2 } from "lucide-react";
import { motion } from "framer-motion";

interface AssetCardProps {
  asset: Asset;
  onClick: () => void;
}

export default function AssetCard({ asset, onClick }: AssetCardProps) {
  const imgUrl = `/api/storage${asset.objectPath}`;

  // Limit tags shown on card
  const displayAiTags = asset.aiTags.slice(0, 3);
  const extraAi = asset.aiTags.length - 3;
  
  return (
    <motion.div 
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ y: -4 }}
      className="masonry-item relative group cursor-pointer rounded-2xl overflow-hidden bg-card border border-white/5 hover:border-white/20 transition-all shadow-lg hover:shadow-xl hover:shadow-black/50"
      onClick={onClick}
    >
      <img 
        src={imgUrl} 
        alt={asset.filename} 
        className="w-full object-cover bg-black/20"
        loading="lazy"
      />
      
      {/* Dark gradient overlay on hover */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
      
      <div className="absolute bottom-0 inset-x-0 p-4 translate-y-4 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300 flex flex-col gap-2">
        <p className="text-sm font-medium text-white truncate drop-shadow-md">{asset.filename}</p>
        
        <div className="flex flex-wrap gap-1.5">
          {asset.aiTagsStatus === 'processing' || asset.aiTagsStatus === 'pending' ? (
            <Badge variant="outline" className="bg-black/50 backdrop-blur-md border-white/20 text-white text-[10px]">
              <Loader2 className="w-3 h-3 animate-spin mr-1" /> AI analyzing
            </Badge>
          ) : (
            <>
              {displayAiTags.map(tag => (
                <Badge key={tag} variant="ai" className="text-[10px] bg-indigo-500/20 backdrop-blur-sm border-indigo-500/30">
                  {tag}
                </Badge>
              ))}
              {extraAi > 0 && (
                <Badge variant="secondary" className="text-[10px] bg-black/50 backdrop-blur-md border-white/10 text-gray-300">
                  +{extraAi}
                </Badge>
              )}
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
}
