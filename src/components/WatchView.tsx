import { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Clock,
  Heart,
  MessageSquare,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  AnimeVideo,
  formatDuration,
  formatRelativeDate,
  formatViews,
} from '../types';
import { CinemaPlayer } from './CinemaPlayer';
import { VideoThumbnail } from './VideoThumbnail';

interface WatchViewProps {
  video: AnimeVideo;
  allVideos: AnimeVideo[];
  isAdmin: boolean;
  adminName: string;
  isInWatchlist: boolean;
  onBack: () => void;
  onSelectVideo: (video: AnimeVideo) => void;
  onToggleLike: (videoId: string) => Promise<void>;
  onToggleWatchlist: (videoId: string) => void;
  onAddComment: (
    videoId: string,
    payload: { text: string; authorName?: string; timecodeSec?: number | null }
  ) => Promise<void>;
  onDeleteVideo: (videoId: string) => Promise<void>;
  onOpenUpload: () => void;
}

export function WatchView({
  video,
  allVideos,
  isAdmin,
  adminName,
  isInWatchlist,
  onBack,
  onSelectVideo,
  onToggleLike,
  onToggleWatchlist,
  onAddComment,
  onDeleteVideo,
  onOpenUpload,
}: WatchViewProps) {
  const [theaterMode, setTheaterMode] = useState(false);
  const [currentPlaybackSec, setCurrentPlaybackSec] = useState(0);
  const [seekRequestSec, setSeekRequestSec] = useState<number | null>(null);
  const [commentText, setCommentText] = useState('');
  const [guestAuthor, setGuestAuthor] = useState('');
  const [attachTimecode, setAttachTimecode] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const relatedVideos = allVideos.filter((v) => v.id !== video.id).slice(0, 8);
  const canDelete = isAdmin;

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?watch=${encodeURIComponent(video.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCommentError(null);
    const trimmed = commentText.trim();
    if (!trimmed) return;
    setSubmittingComment(true);
    try {
      await onAddComment(video.id, {
        text: trimmed,
        authorName: isAdmin ? adminName : guestAuthor.trim() || 'مشاهد Do Anime',
        timecodeSec: attachTimecode ? Math.floor(currentPlaybackSec) : null,
      });
      setCommentText('');
      setAttachTimecode(false);
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'تعذر إرسال التعليق.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDelete = async () => {
    setActionError(null);
    setIsDeleting(true);
    try {
      await onDeleteVideo(video.id);
      onBack();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر حذف الفيديو.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section className="mx-auto max-w-[1400px] px-5 py-6 lg:px-10">
      {/* Quiet return action */}
      <div className="mb-4 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-400 transition-colors hover:text-white whitespace-nowrap shrink-0"
        >
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          العودة إلى المكتبة
        </button>

        <span className="truncate text-xs text-zinc-500">
          {video.seriesTitle} · الموسم {video.seasonNumber} · الحلقة {video.episodeNumber}
        </span>
      </div>

      {/* Main layout: Theater Mode puts player full-width above grid */}
      {theaterMode && (
        <div className="mb-8">
          <CinemaPlayer
            video={video}
            theaterMode={theaterMode}
            onToggleTheater={() => setTheaterMode(false)}
            seekRequestSec={seekRequestSec}
            onSeekHandled={() => setSeekRequestSec(null)}
            onTimeUpdate={setCurrentPlaybackSec}
            onOpenUpload={onOpenUpload}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Primary Watch Column */}
        <div className="space-y-6 lg:col-span-8">
          {!theaterMode && (
            <CinemaPlayer
              video={video}
              theaterMode={theaterMode}
              onToggleTheater={() => setTheaterMode(true)}
              seekRequestSec={seekRequestSec}
              onSeekHandled={() => setSeekRequestSec(null)}
              onTimeUpdate={setCurrentPlaybackSec}
              onOpenUpload={onOpenUpload}
            />
          )}

          {/* Video title + clean unboxed metadata */}
          <div className="space-y-4 border-b border-white/10 pb-6">
            <div>
              <h1 className="text-xl font-bold leading-snug text-white md:text-2xl">
                {video.title}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400">
                <span className="font-semibold text-zinc-200">{video.creatorName}</span>
                <span aria-hidden="true">·</span>
                <span>{video.genre}</span>
                <span aria-hidden="true">·</span>
                <span>{video.language}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{video.quality}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatViews(video.views)}</span>
                <span aria-hidden="true">·</span>
                <span>{formatRelativeDate(video.createdAt)}</span>
              </div>
            </div>

            {/* Action toolbar */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void onToggleLike(video.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  video.isLiked
                    ? 'bg-[#F87171] text-black'
                    : 'bg-[#121212] text-neutral-200 ring-1 ring-white/10 hover:bg-[#1C1C1C]'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${video.isLiked ? 'fill-current' : ''}`}
                  aria-hidden="true"
                />
                <span className="font-mono tabular-nums">{video.likes.toLocaleString('en-US')}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleWatchlist(video.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isInWatchlist
                    ? 'bg-[#F87171]/18 text-[#FCA5A5] ring-1 ring-[#F87171]/40'
                    : 'bg-[#121212] text-neutral-200 ring-1 ring-white/10 hover:bg-[#1C1C1C]'
                }`}
              >
                {isInWatchlist ? (
                  <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                )}
                {isInWatchlist ? 'في قائمتي' : 'أضف لقائمتي'}
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#121212] px-4 py-2 text-xs font-semibold text-neutral-200 ring-1 ring-white/10 transition-colors hover:bg-[#1C1C1C] whitespace-nowrap shrink-0"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                {copiedLink ? 'تم نسخ الرابط' : 'مشاركة'}
              </button>

              {canDelete && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleDelete()}
                  className="inline-flex items-center gap-2 rounded-lg border border-red-500/25 px-3.5 py-2 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/15 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  {isDeleting ? 'جاري الحذف...' : 'حذف الفيديو'}
                </button>
              )}
            </div>

            {/* Synopsis */}
            {actionError && (
              <p
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200"
              >
                {actionError}
              </p>
            )}
            <p className="max-w-3xl text-sm leading-relaxed text-zinc-300">{video.description}</p>
          </div>

          {/* Comments Section */}
          <div className="space-y-5">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              <h2 className="text-base font-bold text-white">
                التعليقات{' '}
                <span className="font-mono text-sm font-normal text-zinc-400 tabular-nums">
                  ({video.comments.length})
                </span>
              </h2>
            </div>

            <form onSubmit={handleCommentSubmit} className="space-y-3">
              {!isAdmin && (
                <input
                  type="text"
                  maxLength={35}
                  value={guestAuthor}
                  onChange={(e) => setGuestAuthor(e.target.value)}
                  placeholder="اسمك (اختياري)"
                  className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-2.5 text-xs text-white placeholder:text-neutral-500 focus:border-[#F87171] focus:outline-none sm:max-w-xs"
                />
              )}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="text"
                  maxLength={600}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="شارك رأيك في الحلقة أو المشهد..."
                  className="flex-1 rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#F87171] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingComment || !commentText.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F87171] px-5 py-3 text-xs font-bold text-black transition-colors hover:bg-[#FCA5A5] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  إرسال
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setAttachTimecode((t) => !t)}
                  className={`inline-flex items-center gap-1.5 text-xs transition-colors ${
                    attachTimecode ? 'font-semibold text-[#F87171]' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {attachTimecode
                    ? `سيتم إرفاق توقيت المشهد (${formatDuration(currentPlaybackSec)})`
                    : `إرفاق توقيت المشهد الحالي (${formatDuration(currentPlaybackSec)})`}
                </button>
                {commentError && <span className="text-xs text-red-400">{commentError}</span>}
              </div>
            </form>

            {video.comments.length === 0 ? (
              <p className="py-4 text-sm text-zinc-500">
                لا توجد تعليقات حتى الآن. كن أول من يعلق على هذه الحلقة.
              </p>
            ) : (
              <div className="divide-y divide-white/8">
                {video.comments.map((comment) => (
                  <article key={comment.id} className="py-4">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-zinc-100">{comment.authorName}</span>
                      <span className="text-zinc-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-zinc-500">{formatRelativeDate(comment.createdAt)}</span>
                      {comment.timecodeSec !== null && (
                        <>
                          <span className="text-zinc-600" aria-hidden="true">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={() => setSeekRequestSec(comment.timecodeSec)}
                            className="font-mono text-[#F87171] hover:underline tabular-nums"
                          >
                            {formatDuration(comment.timecodeSec)}
                          </button>
                        </>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{comment.text}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Up Next Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <h2 className="text-sm font-bold text-white">حلقات وفيديوهات مقترحة</h2>
          <div className="space-y-4">
            {relatedVideos.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectVideo(item)}
                className="group flex w-full items-start gap-3 text-right transition-opacity hover:opacity-95"
              >
                <div className="w-40 shrink-0">
                  <VideoThumbnail
                    src={item.thumbnailUrl}
                    alt={item.title}
                    durationSec={item.durationSec}
                    episodeLabel={`ح ${item.episodeNumber}`}
                    showPlayAffordance={false}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1 pt-0.5">
                  <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-neutral-100 transition-colors group-hover:text-[#FCA5A5]">
                    {item.title}
                  </h3>
                  <p className="truncate text-[11px] text-zinc-400">{item.creatorName}</p>
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    {item.genre} · {formatViews(item.views)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
}
