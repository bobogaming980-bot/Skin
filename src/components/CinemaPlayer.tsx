import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Subtitles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimeVideo, formatDuration } from '../types';

interface CinemaPlayerProps {
  video: AnimeVideo;
  theaterMode: boolean;
  onToggleTheater: () => void;
  seekRequestSec: number | null;
  onSeekHandled: () => void;
  onTimeUpdate?: (sec: number) => void;
  onOpenUpload?: () => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function CinemaPlayer({
  video,
  theaterMode,
  onToggleTheater,
  seekRequestSec,
  onSeekHandled,
  onTimeUpdate,
  onOpenUpload,
}: CinemaPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isRealVideo = Boolean(video.videoUrl);
  const showcaseLoopDuration = 32; // Smooth 32s theatrical preview loop for curated showcase entries
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(isRealVideo ? video.durationSec || 0 : showcaseLoopDuration);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimerRef = useRef<number | null>(null);

  // Reset player state when switching videos
  useEffect(() => {
    setCurrentTime(0);
    setDuration(video.videoUrl ? video.durationSec || 0 : showcaseLoopDuration);
    setVideoError(null);
    setIsPlaying(true);
    setPlaybackRate(1);
  }, [video.id, video.videoUrl, video.durationSec]);

  // Showcase timer loop
  useEffect(() => {
    if (isRealVideo || !isPlaying) return;
    const interval = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.25 * playbackRate;
        const wrapped = next >= showcaseLoopDuration ? 0 : next;
        onTimeUpdate?.(wrapped);
        return wrapped;
      });
    }, 250);
    return () => window.clearInterval(interval);
  }, [isRealVideo, isPlaying, playbackRate, onTimeUpdate]);

  // Real HTML5 video sync
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !isRealVideo) return;
    el.volume = isMuted ? 0 : volume;
    el.playbackRate = playbackRate;
  }, [isRealVideo, volume, isMuted, playbackRate]);

  // External seek request (e.g., clicking a timestamp inside a comment)
  useEffect(() => {
    if (seekRequestSec === null) return;
    const clamped = Math.max(0, Math.min(duration || video.durationSec, seekRequestSec));
    if (isRealVideo && videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
    setCurrentTime(clamped);
    onTimeUpdate?.(clamped);
    onSeekHandled();
  }, [seekRequestSec, duration, video.durationSec, isRealVideo, onSeekHandled, onTimeUpdate]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = () => {
    if (isRealVideo && videoRef.current) {
      if (videoRef.current.paused) {
        void videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
      }
      return;
    }
    setIsPlaying((p) => !p);
  };

  const skipBy = (delta: number) => {
    const maxDur = duration || 1;
    const next = Math.max(0, Math.min(maxDur, currentTime + delta));
    if (isRealVideo && videoRef.current) {
      videoRef.current.currentTime = next;
    }
    setCurrentTime(next);
    onTimeUpdate?.(next);
  };

  const handleSeek = (nextTime: number) => {
    if (isRealVideo && videoRef.current) {
      videoRef.current.currentTime = nextTime;
    }
    setCurrentTime(nextTime);
    onTimeUpdate?.(nextTime);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void containerRef.current.requestFullscreen().catch(() => {});
    }
  };

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    setPlaybackRate(next);
  };

  // Keyboard shortcuts when player is focused
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      skipBy(10);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      skipBy(-10);
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      setIsMuted((m) => !m);
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFullscreen();
    }
  };

  const revealControls = () => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    if (isPlaying) {
      hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3200);
    }
  };

  const activeSubtitle =
    !isRealVideo && showSubtitles && video.showcaseSubtitles
      ? video.showcaseSubtitles.find((s) => currentTime >= s.start && currentTime < s.end)
      : null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseMove={revealControls}
      onMouseLeave={() => isPlaying && setControlsVisible(false)}
      className="group relative aspect-video w-full overflow-hidden rounded-2xl bg-black outline-none ring-1 ring-white/15 focus-visible:ring-2 focus-visible:ring-[#F87171]"
      aria-label={`مشغل الفيديو: ${video.title}`}
    >
      {/* Video surface */}
      {isRealVideo ? (
        <video
          ref={videoRef}
          src={video.videoUrl ?? undefined}
          poster={video.thumbnailUrl}
          playsInline
          autoPlay
          onClick={togglePlay}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            setCurrentTime(t);
            onTimeUpdate?.(t);
          }}
          onError={() =>
            setVideoError('تعذر تشغيل مصدر هذا الفيديو. تأكد من أن الصيغة مدعومة (MP4 أو WebM).')
          }
          className="h-full w-full cursor-pointer object-contain bg-black"
        />
      ) : (
        <div
          onClick={togglePlay}
          className="relative h-full w-full cursor-pointer overflow-hidden bg-[#050608]"
        >
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            referrerPolicy="no-referrer"
            className={`h-full w-full object-cover ${
              isPlaying ? 'animate-cinema-pan' : 'animate-cinema-pan-paused'
            }`}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35" />

          {/* Top quiet showcase caption */}
          <div className="pointer-events-none absolute top-4 right-4 left-4 flex items-center justify-between gap-4 text-xs text-zinc-200/90">
            <span className="truncate font-medium">
              {video.seriesTitle} · الموسم {video.seasonNumber} · الحلقة {video.episodeNumber}
            </span>
            <span className="shrink-0 font-mono text-[11px] text-zinc-300">
              معاينة سينمائية · {video.quality}
            </span>
          </div>

          {/* Timed Arabic anime subtitles */}
          {activeSubtitle && (
            <div className="pointer-events-none absolute inset-x-6 bottom-20 flex justify-center">
              <p className="max-w-2xl rounded-lg bg-black/75 px-4 py-2 text-center text-sm font-medium leading-relaxed text-white shadow-lg backdrop-blur-xs md:text-base">
                {activeSubtitle.text}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Error overlay */}
      {videoError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/90 p-6 text-center">
          <p className="max-w-md text-sm text-zinc-200">{videoError}</p>
          {onOpenUpload && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-2 rounded-lg bg-[#F87171] px-4 py-2 text-xs font-bold text-black transition-colors hover:bg-[#FCA5A5]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              رفع فيديو جديد
            </button>
          )}
        </div>
      )}

      {/* Center pause indicator */}
      {!isPlaying && !videoError && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="تشغيل الفيديو"
          className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#F87171] text-black shadow-2xl transition-transform duration-150 hover:scale-105"
        >
          <Play className="h-7 w-7 fill-current -mr-0.5" aria-hidden="true" />
        </button>
      )}

      {/* Bottom cinema control bar */}
      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-4 pt-10 pb-3 transition-opacity duration-200 ${
          controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Seek bar (LTR timeline makes scrubbing intuitive for media players) */}
        <div dir="ltr" className="mb-2.5 flex items-center gap-3">
          <span className="font-mono tabular-nums text-[11px] text-zinc-200">
            {formatDuration(currentTime)}
          </span>
          <div className="relative flex flex-1 items-center">
            <input
              type="range"
              min={0}
              max={Math.max(duration, 1)}
              step={0.1}
              value={Math.min(currentTime, Math.max(duration, 1))}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="شريط تقدم الفيديو"
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/25 accent-[#F87171]"
              style={{
                background: `linear-gradient(to right, #F87171 ${progressPct}%, rgba(255,255,255,0.22) ${progressPct}%)`,
              }}
            />
          </div>
          <span className="font-mono tabular-nums text-[11px] text-zinc-400">
            {formatDuration(duration)}
          </span>
        </div>

        {/* Control buttons row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => skipBy(-10)}
              aria-label="ترجيع 10 ثوانٍ"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-200 transition-colors hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => skipBy(10)}
              aria-label="تقديم 10 ثوانٍ"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-200 transition-colors hover:bg-white/10 hover:text-white"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
            </button>

            {isRealVideo && (
              <div className="hidden items-center gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-200 transition-colors hover:bg-white/10 hover:text-white"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <input
                  dir="ltr"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    if (v > 0 && isMuted) setIsMuted(false);
                  }}
                  aria-label="مستوى الصوت"
                  className="h-1 w-20 cursor-pointer accent-[#F87171]"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!isRealVideo && (
              <button
                type="button"
                onClick={() => setShowSubtitles((s) => !s)}
                aria-label="تبديل الترجمة العربية"
                className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showSubtitles
                    ? 'bg-white/15 text-white'
                    : 'text-zinc-400 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Subtitles className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">الترجمة</span>
              </button>
            )}

            <button
              type="button"
              onClick={cycleSpeed}
              aria-label="تغيير سرعة التشغيل"
              className="flex h-9 items-center justify-center rounded-lg px-2.5 font-mono text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              onClick={onToggleTheater}
              aria-label={theaterMode ? 'إلغاء وضع المسرح' : 'وضع المسرح'}
              className="hidden h-9 items-center justify-center rounded-lg px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 hover:text-white lg:flex whitespace-nowrap shrink-0"
            >
              {theaterMode ? 'عرض قياسي' : 'وضع المسرح'}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-200 transition-colors hover:bg-white/10 hover:text-white"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
