import { useState } from 'react';
import { Film, Play } from 'lucide-react';
import { formatDuration } from '../types';

interface VideoThumbnailProps {
  src: string;
  alt: string;
  durationSec: number;
  episodeLabel?: string;
  className?: string;
  showPlayAffordance?: boolean;
}

export function VideoThumbnail({
  src,
  alt,
  durationSec,
  episodeLabel,
  className = '',
  showPlayAffordance = true,
}: VideoThumbnailProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-xl bg-[#0D0D0D] ring-1 ring-white/10 ${className}`}
    >
      {!failed && src ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#171717] via-[#0D0D0D] to-black p-4 text-center">
          <Film className="h-7 w-7 text-neutral-500" aria-hidden="true" />
          <span className="line-clamp-2 max-w-[200px] text-xs font-medium text-neutral-400">
            {alt}
          </span>
        </div>
      )}

      {/* Measured bottom contrast scrim */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

      {/* Center play icon on hover */}
      {showPlayAffordance && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors duration-200 group-hover:bg-black/30">
          <div className="flex h-12 w-12 scale-90 items-center justify-center rounded-full bg-[#F87171] text-black opacity-0 shadow-lg transition-all duration-200 group-hover:scale-100 group-hover:opacity-100">
            <Play className="h-5 w-5 fill-current -mr-0.5" aria-hidden="true" />
          </div>
        </div>
      )}

      {/* Clean unboxed bottom metadata strip */}
      <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-xs font-medium text-white/95">
        <span className="truncate text-[11px] tracking-wide text-zinc-200">
          {episodeLabel || ''}
        </span>
        <span className="font-mono tabular-nums rounded bg-black/75 px-1.5 py-0.5 text-[11px] text-white">
          {formatDuration(durationSec)}
        </span>
      </div>
    </div>
  );
}
