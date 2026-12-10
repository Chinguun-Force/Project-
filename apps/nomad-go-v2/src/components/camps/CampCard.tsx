import { Star, Lock } from 'lucide-react';
import type { AimagCamp } from '@/lib/data/aimags';

interface CampCardProps {
  camp: AimagCamp;
}

export default function CampCard({ camp }: CampCardProps) {
  return (
    <div className="bg-nomad-surface rounded-xl border border-nomad-line/50 p-2.5 flex items-center justify-between">
      <div className={camp.isBlurred ? 'blur-[5px] select-none pointer-events-none' : ''}>
        <p className="text-[13px] font-extrabold text-white">{camp.name}</p>
        <div className="flex items-center gap-1 mt-0.5">
          {Array.from({ length: camp.rating }).map((_, i) => (
            <Star key={i} size={10} className="text-nomad-lime fill-nomad-lime" />
          ))}
        </div>
      </div>
      <div className="flex flex-col items-end gap-1">
        {camp.isBlurred ? (
          <span
            className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-nomad-surface text-nomad-muted border border-nomad-line/80 flex items-center gap-1 cursor-not-allowed select-none"
            aria-disabled="true"
          >
            <Lock size={10} />
            Coming Soon
          </span>
        ) : (
          <span className="text-[13px] font-extrabold text-white">
            ₮{camp.pricePerNight.toLocaleString()}
          </span>
        )}
        {!camp.isBlurred && (
          <span className="text-[10px] font-bold text-nomad-muted">per night</span>
        )}
      </div>
    </div>
  );
}
