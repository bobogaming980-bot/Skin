import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Film,
  ImagePlus,
  Link2,
  LogIn,
  LogOut,
  Play,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AnimeVideo,
  LANGUAGES,
  QUALITIES,
  UPLOAD_GENRES,
  formatDuration,
  formatViews,
} from '../types';
import { AuthUserProfile, uploadVideoWithProgress } from '../lib/api';
import { VideoThumbnail } from './VideoThumbnail';

interface UploadStudioProps {
  videos: AnimeVideo[];
  currentUser: AuthUserProfile | null;
  authLoading: boolean;
  authError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchAccount: () => Promise<void>;
  onBackToHome: () => void;
  onUploaded: (video: AnimeVideo) => void;
  onSelectVideo: (video: AnimeVideo) => void;
  onDeleteVideo: (videoId: string) => Promise<void>;
}

async function extractVideoMetadataAndFrame(
  file: File
): Promise<{ durationSec: number; frameBlob: Blob | null; previewUrl: string | null }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const vid = document.createElement('video');
    vid.preload = 'metadata';
    vid.muted = true;
    vid.playsInline = true;
    vid.src = objectUrl;

    let finished = false;
    const done = (durationSec: number, frameBlob: Blob | null, previewUrl: string | null) => {
      if (finished) return;
      finished = true;
      URL.revokeObjectURL(objectUrl);
      resolve({ durationSec, frameBlob, previewUrl });
    };

    const timer = window.setTimeout(() => done(120, null, null), 6000);

    vid.onloadedmetadata = () => {
      const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? Math.round(vid.duration) : 120;
      const targetSec = Math.min(Math.max(0.5, dur * 0.15), Math.max(0.5, dur - 0.5));
      try {
        vid.currentTime = targetSec;
      } catch {
        window.clearTimeout(timer);
        done(dur, null, null);
      }
    };

    vid.onseeked = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? Math.round(vid.duration) : 120;
      try {
        const canvas = document.createElement('canvas');
        const w = Math.min(1280, vid.videoWidth || 1280);
        const h = Math.round((w / (vid.videoWidth || 16)) * (vid.videoHeight || 9));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          done(dur, null, null);
          return;
        }
        ctx.drawImage(vid, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              done(dur, null, null);
              return;
            }
            const previewUrl = URL.createObjectURL(blob);
            done(dur, blob, previewUrl);
          },
          'image/jpeg',
          0.86
        );
      } catch {
        done(dur, null, null);
      }
    };

    vid.onerror = () => {
      window.clearTimeout(timer);
      done(120, null, null);
    };
  });
}

export function UploadStudio({
  videos,
  currentUser,
  authLoading,
  authError,
  onSignIn,
  onSignOut,
  onSwitchAccount,
  onBackToHome,
  onUploaded,
  onSelectVideo,
  onDeleteVideo,
}: UploadStudioProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);

  const [signingIn, setSigningIn] = useState(false);

  // Upload form state
  const [sourceMode, setSourceMode] = useState<'file' | 'url'>('file');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [thumbFile, setThumbFile] = useState<File | Blob | null>(null);
  const [thumbPreview, setThumbPreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [title, setTitle] = useState('');
  const [seriesTitle, setSeriesTitle] = useState('');
  const [description, setDescription] = useState('');
  const [genre, setGenre] = useState<string>(UPLOAD_GENRES[0]);
  const [episodeNumber, setEpisodeNumber] = useState(1);
  const [seasonNumber, setSeasonNumber] = useState(1);
  const [language, setLanguage] = useState<string>(LANGUAGES[0]);
  const [quality, setQuality] = useState<string>(QUALITIES[1]);
  const [durationSec, setDurationSec] = useState(120);
  const [creatorName, setCreatorName] = useState('stadio Do Anime');

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successVideo, setSuccessVideo] = useState<AnimeVideo | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (thumbPreview && thumbPreview.startsWith('blob:')) {
        URL.revokeObjectURL(thumbPreview);
      }
    };
  }, [thumbPreview]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const handleVideoFileSelect = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const validTypes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v'];
    if (!validTypes.includes(file.type)) {
      setError('يرجى اختيار ملف فيديو بصيغة MP4 أو WebM أو MOV.');
      return;
    }
    if (file.size > 1024 * 1024 * 1024) {
      setError('الحد الأقصى لحجم الفيديو هو 1 جيجابايت.');
      return;
    }

    setVideoFile(file);
    if (!title.trim()) {
      const cleaned = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(cleaned.slice(0, 100));
    }

    const extracted = await extractVideoMetadataAndFrame(file);
    setDurationSec(extracted.durationSec);
    if (!thumbFile && extracted.frameBlob && extracted.previewUrl) {
      setThumbFile(extracted.frameBlob);
      setThumbPreview(extracted.previewUrl);
    }
  };

  const handleThumbFileSelect = (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('صورة الغلاف يجب أن تكون بصيغة JPG أو PNG أو WebP.');
      return;
    }
    if (thumbPreview && thumbPreview.startsWith('blob:')) {
      URL.revokeObjectURL(thumbPreview);
    }
    setThumbFile(file);
    setThumbPreview(URL.createObjectURL(file));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessVideo(null);

    if (title.trim().length < 2) {
      setError('يرجى إدخال عنوان واضح للحلقة أو الفيديو.');
      return;
    }
    if (sourceMode === 'file' && !videoFile) {
      setError('يرجى اختيار ملف فيديو لرفعه من جهازك.');
      return;
    }
    if (sourceMode === 'url' && !externalUrl.trim()) {
      setError('يرجى إدخال رابط فيديو مباشر (https://...).');
      return;
    }

    setIsUploading(true);
    setUploadProgress(5);
    try {
      const uploaded = await uploadVideoWithProgress(
        {
          videoFile: sourceMode === 'file' ? videoFile : null,
          thumbnailFile: thumbFile,
          externalUrl: sourceMode === 'url' ? externalUrl.trim() : '',
          title: title.trim(),
          seriesTitle: seriesTitle.trim() || title.trim(),
          description: description.trim(),
          genre,
          episodeNumber,
          seasonNumber,
          language,
          quality,
          durationSec,
          creatorName: creatorName.trim() || 'stadio Do Anime',
        },
        setUploadProgress
      );
      setSuccessVideo(uploaded);
      onUploaded(uploaded);

      setVideoFile(null);
      setExternalUrl('');
      setThumbFile(null);
      setThumbPreview(null);
      setTitle('');
      setSeriesTitle('');
      setDescription('');
      setEpisodeNumber((n) => n + 1);
      setUploadProgress(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر رفع الفيديو.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      await onDeleteVideo(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الفيديو.');
    } finally {
      setDeletingId(null);
    }
  };

  if (authLoading) {
    return (
      <section className="mx-auto max-w-lg px-5 py-20 lg:px-8">
        <div className="rounded-2xl border border-white/12 bg-[#0D0D0D] p-8 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#F87171] border-t-transparent" />
          <p className="mt-4 text-xs text-neutral-400">جاري التحقق من حالة الحساب...</p>
        </div>
      </section>
    );
  }

  // OWNER-ONLY GATE 1: Not signed in yet
  if (!currentUser) {
    return (
      <section className="mx-auto max-w-lg px-5 py-16 lg:px-8">
        <div className="rounded-2xl border border-white/12 bg-[#0D0D0D] p-7">
          <div className="mb-6 flex items-center gap-4">
            <img
              src="/assets/aistudio/stadio_Do_Anime_20261212_035438______441bd2ce.png"
              alt="stadio Do Anime"
              className="h-14 w-14 shrink-0 rounded-xl bg-black object-cover ring-1 ring-white/12"
            />
            <div>
              <p className="text-xs font-medium text-[#F87171]">لوحة تحكم محمية</p>
              <h1 className="mt-0.5 text-xl font-bold text-white">دخول مالك المنصة</h1>
            </div>
          </div>

          <div className="space-y-5">
            <p className="text-xs leading-relaxed text-neutral-400">
              رفع الفيديوهات وإدارة الحلقات على <strong className="text-white">stadio Do Anime</strong>{' '}
              متاح لحساب مالك المنصة فقط. سجّل الدخول بحساب Google المعتمد لفتح استوديو الرفع.
            </p>

            {authError && (
              <p
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200"
              >
                {authError}
              </p>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#F87171] py-3.5 text-sm font-bold text-black transition-colors hover:bg-[#FCA5A5] disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {signingIn ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول بحساب Google للمالك'}
            </button>

            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-black py-3 text-xs font-semibold text-neutral-300 transition-colors hover:border-white/25 hover:text-white"
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              العودة إلى المكتبة
            </button>
          </div>
        </div>
      </section>
    );
  }

  // OWNER-ONLY GATE 2: Signed in, but NOT the owner email
  if (!currentUser.isOwner) {
    return (
      <section className="mx-auto max-w-lg px-5 py-16 lg:px-8">
        <div className="rounded-2xl border border-white/12 bg-[#0D0D0D] p-7">
          <div className="mb-5 flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F87171]/15 text-[#F87171]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#F87171]">حساب مشاهد</p>
              <h1 className="mt-0.5 truncate text-lg font-bold text-white">
                رفع الفيديوهات متاح لمالك المنصة فقط
              </h1>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-neutral-400">
            تم تسجيل الدخول بحساب{' '}
            <span className="font-mono text-neutral-200" dir="ltr">
              {currentUser.email}
            </span>
            . هذا الحساب مسجل كمشاهد فقط؛ لرفع الفيديوهات يرجى تبديل الحساب واختيار حساب المالك
            المعتمد للمنصة.
          </p>

          {authError && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200"
            >
              {authError}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={signingIn}
              onClick={async () => {
                setSigningIn(true);
                try {
                  await onSwitchAccount();
                } finally {
                  setSigningIn(false);
                }
              }}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#F87171] py-3 text-xs font-bold text-black transition-colors hover:bg-[#FCA5A5] disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              {signingIn ? 'جاري فتح الحسابات...' : 'اختيار حساب Google المالك'}
            </button>
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-black px-4 py-3 text-xs font-semibold text-neutral-300 transition-colors hover:border-[#F87171]/60 hover:text-white"
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              تصفح المكتبة
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1360px] px-5 py-10 lg:px-10">
      {/* Owner Studio Header */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="flex items-center gap-4">
          <img
            src="/assets/aistudio/stadio_Do_Anime_20261212_035438______441bd2ce.png"
            alt="stadio Do Anime"
            className="h-14 w-14 shrink-0 rounded-xl bg-black object-cover ring-1 ring-white/12"
          />
          <div>
            <p className="text-xs font-medium text-[#F87171]">
              لوحة المالك الحصرية · {currentUser.displayName}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white md:text-3xl">
              رفع حلقة أو فيديو أنمي جديد
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0D0D0D] px-4 py-2 text-xs font-semibold text-neutral-300 transition-colors hover:border-[#F87171]/60 hover:text-white whitespace-nowrap shrink-0"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          تسجيل الخروج
        </button>
      </div>

      {/* Main 2-column studio grid */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-8">
          {/* Source mode switcher */}
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#0D0D0D] p-1 ring-1 ring-white/12">
            <button
              type="button"
              onClick={() => setSourceMode('file')}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sourceMode === 'file'
                  ? 'bg-[#F87171] text-black'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              رفع ملف من الجهاز
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('url')}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sourceMode === 'url'
                  ? 'bg-[#F87171] text-black'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              رابط فيديو مباشر
            </button>
          </div>

          {/* File dropzone or URL input */}
          {sourceMode === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void handleVideoFileSelect(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition-colors ${
                isDragging
                  ? 'border-[#F87171] bg-[#F87171]/10'
                  : 'border-white/20 bg-[#0D0D0D] hover:border-[#F87171]/55'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
                className="hidden"
                onChange={(e) => void handleVideoFileSelect(e.target.files?.[0])}
              />
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#F87171]/12 text-[#F87171]">
                <Film className="h-6 w-6" aria-hidden="true" />
              </div>
              {videoFile ? (
                <>
                  <p className="text-sm font-semibold text-white">{videoFile.name}</p>
                  <p className="mt-1 font-mono text-xs text-neutral-400 tabular-nums">
                    {(videoFile.size / (1024 * 1024)).toFixed(1)} MB · المدة {formatDuration(durationSec)}
                  </p>
                  <span className="mt-3 text-xs font-semibold text-[#F87171] hover:underline">
                    اضغط لاختيار ملف فيديو آخر
                  </span>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-white">
                    اسحب ملف الفيديو وأفلته هنا، أو اضغط للاختيار
                  </p>
                  <p className="mt-1.5 text-xs text-neutral-400">
                    يدعم MP4 و WebM و MOV حتى 1 جيجابايت · يتم استخراج صورة الغلاف تلقائياً
                  </p>
                </>
              )}
            </div>
          ) : (
            <div>
              <label htmlFor="external-video-url" className="mb-2 block text-xs font-semibold text-neutral-300">
                رابط الفيديو المباشر (MP4 / WebM)
              </label>
              <input
                id="external-video-url"
                dir="ltr"
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://example.com/anime-episode.mp4"
                className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#F87171] focus:outline-none"
              />
            </div>
          )}

          {/* Metadata inputs */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="video-title" className="mb-2 block text-xs font-semibold text-neutral-300">
                عنوان الفيديو أو الحلقة *
              </label>
              <input
                id="video-title"
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: معركة القمة في وادي الضباب — الحلقة 12"
                className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#F87171] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="series-title" className="mb-2 block text-xs font-semibold text-neutral-300">
                اسم الأنمي / السلسلة
              </label>
              <input
                id="series-title"
                type="text"
                maxLength={80}
                value={seriesTitle}
                onChange={(e) => setSeriesTitle(e.target.value)}
                placeholder="مثال: نصل الغسق"
                className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#F87171] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="creator-name" className="mb-2 block text-xs font-semibold text-neutral-300">
                اسم القناة الظاهر
              </label>
              <input
                id="creator-name"
                type="text"
                maxLength={40}
                value={creatorName}
                onChange={(e) => setCreatorName(e.target.value)}
                placeholder="stadio Do Anime"
                className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#F87171] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="video-genre" className="mb-2 block text-xs font-semibold text-neutral-300">
                التصنيف
              </label>
              <select
                id="video-genre"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 text-sm text-white focus:border-[#F87171] focus:outline-none"
              >
                {UPLOAD_GENRES.map((g) => (
                  <option key={g} value={g} className="bg-[#0D0D0D]">
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="season-num" className="mb-2 block text-xs font-semibold text-neutral-300">
                  الموسم
                </label>
                <input
                  id="season-num"
                  type="number"
                  min={1}
                  max={99}
                  value={seasonNumber}
                  onChange={(e) => setSeasonNumber(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 font-mono text-sm text-white tabular-nums focus:border-[#F87171] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="episode-num" className="mb-2 block text-xs font-semibold text-neutral-300">
                  رقم الحلقة
                </label>
                <input
                  id="episode-num"
                  type="number"
                  min={1}
                  max={9999}
                  value={episodeNumber}
                  onChange={(e) => setEpisodeNumber(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 font-mono text-sm text-white tabular-nums focus:border-[#F87171] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="video-lang" className="mb-2 block text-xs font-semibold text-neutral-300">
                اللغة / الترجمة
              </label>
              <select
                id="video-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 text-sm text-white focus:border-[#F87171] focus:outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l} className="bg-[#0D0D0D]">
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="video-quality" className="mb-2 block text-xs font-semibold text-neutral-300">
                دقة العرض
              </label>
              <select
                id="video-quality"
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 font-mono text-sm text-white focus:border-[#F87171] focus:outline-none"
              >
                {QUALITIES.map((q) => (
                  <option key={q} value={q} className="bg-[#0D0D0D]">
                    {q}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="video-desc" className="mb-2 block text-xs font-semibold text-neutral-300">
                وصف الحلقة أو الملخص
              </label>
              <textarea
                id="video-desc"
                rows={4}
                maxLength={1500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="اكتب نبذة عن أحداث الحلقة أو تفاصيل المونتاج..."
                className="w-full resize-none rounded-xl border border-white/12 bg-[#0D0D0D] px-4 py-3 text-sm leading-relaxed text-white placeholder:text-neutral-500 focus:border-[#F87171] focus:outline-none"
              />
            </div>
          </div>

          {/* Progress & Feedback */}
          {isUploading && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-neutral-300">
                <span>جاري رفع الفيديو ومعالجته...</span>
                <span className="font-mono tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/12">
                <div
                  className="h-full bg-[#F87171] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-200"
            >
              {error}
            </div>
          )}

          {successVideo && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F87171]/35 bg-[#F87171]/10 px-4 py-3 text-xs text-white">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F87171]" aria-hidden="true" />
                <span>تم نشر "{successVideo.title}" بنجاح على stadio Do Anime.</span>
              </div>
              <button
                type="button"
                onClick={() => onSelectVideo(successVideo)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F87171] px-3 py-1.5 font-bold text-black transition-colors hover:bg-[#FCA5A5] whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                شاهد الآن
              </button>
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={isUploading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F87171] px-6 py-3 text-sm font-bold text-black transition-colors hover:bg-[#FCA5A5] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {isUploading ? 'جاري النشر...' : 'نشر الفيديو الآن'}
            </button>
          </div>
        </form>

        {/* Right column: Cover Thumbnail & Owner Library Manager */}
        <aside className="space-y-6 lg:col-span-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">صورة الغلاف ومعاينة البطاقة</h2>
              <button
                type="button"
                onClick={() => thumbInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F87171] hover:underline whitespace-nowrap shrink-0"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                اختيار غلاف مخصص
              </button>
              <input
                ref={thumbInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleThumbFileSelect(e.target.files?.[0])}
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0D0D0D] p-4">
              <VideoThumbnail
                src={thumbPreview || '/assets/images/hero_anime_blade_1797041075860.jpg'}
                alt={title || 'معاينة الفيديو الجديد'}
                durationSec={durationSec}
                episodeLabel={`م ${seasonNumber} · ح ${episodeNumber} · ${quality}`}
                showPlayAffordance={false}
              />
              <div className="mt-3.5 space-y-1.5">
                <h3 className="line-clamp-2 text-sm font-semibold text-white">
                  {title.trim() || 'عنوان الفيديو سيظهر هنا'}
                </h3>
                <p className="text-xs text-neutral-400">
                  {genre} · {language} · {creatorName.trim() || 'stadio Do Anime'}
                </p>
              </div>
            </div>
          </div>

          {/* Owner Video Management List */}
          <div className="space-y-3 border-t border-white/10 pt-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">إدارة فيديوهات المنصة</h2>
              <span className="font-mono text-xs text-neutral-500 tabular-nums">
                {videos.length}
              </span>
            </div>

            <div className="max-h-96 space-y-2.5 overflow-y-auto pl-1">
              {videos.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#0D0D0D] p-3"
                >
                  <button
                    type="button"
                    onClick={() => onSelectVideo(v)}
                    className="min-w-0 flex-1 text-right"
                  >
                    <p className="truncate text-xs font-semibold text-white hover:text-[#FCA5A5]">
                      {v.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-400 tabular-nums">
                      {v.genre} · {formatViews(v.views)}
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === v.id}
                    onClick={() => void handleDelete(v.id)}
                    aria-label={`حذف ${v.title}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-red-500/15 hover:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
