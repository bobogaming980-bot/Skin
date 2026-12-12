import { motion } from 'motion/react';
import { ArrowLeft, Lock, Play, Upload } from 'lucide-react';
import { AnimeVideo, formatDuration } from '../types';

interface IntroViewProps {
  videos: AnimeVideo[];
  isAdmin: boolean;
  onEnterPlatform: () => void;
  onGoToUpload: () => void;
  onSelectVideo: (video: AnimeVideo) => void;
}

export function IntroView({
  videos,
  isAdmin,
  onEnterPlatform,
  onGoToUpload,
  onSelectVideo,
}: IntroViewProps) {
  const previewVideos = videos.slice(0, 3);

  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-black text-white">
      {/* Subtle soft-red top illumination hairline */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-[#F87171]/55 to-transparent" />

      {/* Minimal Opening Top Bar */}
      <header className="mx-auto flex h-20 w-full max-w-[1360px] items-center justify-between gap-8 px-6 lg:px-10">
        <span className="font-brand text-base font-bold tracking-wide text-white whitespace-nowrap shrink-0" dir="ltr">
          stadio Do <span className="text-[#F87171]">Anime</span>
        </span>

        <button
          type="button"
          onClick={onEnterPlatform}
          className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-300 transition-colors hover:text-[#F87171] whitespace-nowrap shrink-0"
        >
          <span>تخطي إلى المكتبة</span>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </header>

      {/* Centerpiece Opening Showcase */}
      <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col justify-center px-6 py-10 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Brand Logo & Opening Copy */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-start space-y-7 lg:col-span-6"
          >
            {/* User's Official Black & White Logo seamlessly blended onto #000000 */}
            <div className="w-full max-w-[380px] overflow-hidden bg-black">
              <img
                src="/assets/aistudio/stadio_Do_Anime_20261212_035438______441bd2ce.png"
                alt="stadio Do Anime — للانميات الذكاء الاصطناعي"
                className="h-auto w-full object-cover object-[50%_57%] aspect-[16/7] scale-[1.18]"
              />
            </div>

            <div className="space-y-3">
              <h1
                className="text-3xl font-extrabold leading-[1.25] tracking-tight text-white md:text-4xl lg:text-[44px]"
                style={{ textWrap: 'balance' }}
              >
                منصة عرض ومشاهدة أنميات الذكاء الاصطناعي
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-neutral-400 md:text-base">
                شاهد أحدث حلقات وأعمال stadio Do Anime بجودة سينمائية، احفظ حلقاتك المفضلة في
                قائمتك، وتفاعل عبر التعليقات المرتبطة بتوقيت المشهد.
              </p>
            </div>

            {/* Primary & Secondary Soft-Red CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onEnterPlatform}
                className="inline-flex items-center gap-2.5 rounded-xl bg-[#F87171] px-7 py-3.5 text-sm font-bold text-black transition-colors hover:bg-[#FCA5A5] whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                ادخل إلى المنصة
              </button>

              <button
                type="button"
                onClick={onGoToUpload}
                className="inline-flex items-center gap-2.5 rounded-xl border border-[#F87171]/35 bg-black px-6 py-3.5 text-sm font-semibold text-[#FCA5A5] transition-colors hover:border-[#F87171] hover:bg-[#F87171]/10 whitespace-nowrap shrink-0"
              >
                {isAdmin ? (
                  <Upload className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Lock className="h-4 w-4" aria-hidden="true" />
                )}
                {isAdmin ? 'استوديو الرفع' : 'دخول المالك'}
              </button>
            </div>

            {/* Quiet 3-column capability strip */}
            <div className="grid w-full max-w-xl grid-cols-3 gap-6 border-t border-white/12 pt-6">
              <div>
                <p className="font-mono text-lg font-semibold text-white tabular-nums">4K / 1080p</p>
                <p className="mt-1 text-xs text-neutral-400">عرض سينمائي مباشر</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-white tabular-nums">1 GB</p>
                <p className="mt-1 text-xs text-neutral-400">رفع فوري من جهازك</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-white tabular-nums">
                  {videos.length}
                </p>
                <p className="mt-1 text-xs text-neutral-400">أعمال متاحة الآن</p>
              </div>
            </div>
          </motion.div>

          {/* Editorial Filmstrip Visual Column */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4 lg:col-span-6"
          >
            {previewVideos[0] && (
              <button
                type="button"
                onClick={() => onSelectVideo(previewVideos[0])}
                className="group relative block aspect-video w-full overflow-hidden rounded-2xl border border-white/15 bg-[#0A0A0A] text-right"
              >
                <img
                  src={previewVideos[0].thumbnailUrl}
                  alt={previewVideos[0].title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F87171] text-black shadow-2xl transition-transform duration-200 group-hover:scale-105">
                    <Play className="h-5 w-5 fill-current -mr-0.5" aria-hidden="true" />
                  </span>
                </div>
                <div className="pointer-events-none absolute inset-x-5 bottom-4 flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[11px] text-neutral-300">
                      العرض الافتتاحي · {previewVideos[0].genre} · {previewVideos[0].quality}
                    </p>
                    <p className="mt-0.5 truncate text-base font-bold text-white">
                      {previewVideos[0].title}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-neutral-200 tabular-nums">
                    {formatDuration(previewVideos[0].durationSec)}
                  </span>
                </div>
              </button>
            )}

            {previewVideos.length > 1 && (
              <div className="grid grid-cols-2 gap-4">
                {previewVideos.slice(1, 3).map((vid) => (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => onSelectVideo(vid)}
                    className="group relative block aspect-video w-full overflow-hidden rounded-xl border border-white/12 bg-[#0A0A0A] text-right"
                  >
                    <img
                      src={vid.thumbnailUrl}
                      alt={vid.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-3 bottom-2.5">
                      <p className="truncate text-xs font-semibold text-white">{vid.title}</p>
                      <p className="mt-0.5 text-[11px] text-neutral-300">
                        {vid.genre} · ح {vid.episodeNumber}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        </div>
      </main>

      {/* Quiet Opening Footer */}
      <footer className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-4 border-t border-white/10 px-6 py-5 text-xs text-neutral-500 lg:px-10">
        <span>stadio Do Anime — للانميات الذكاء الاصطناعي</span>
        <span>واجهة سوداء سينمائية · بث ورفع مباشر</span>
      </footer>
    </div>
  );
}
