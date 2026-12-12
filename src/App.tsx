import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Bookmark,
  BookmarkCheck,
  Clock,
  Film,
  Lock,
  Play,
  Search,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import {
  ANIME_GENRES,
  AnimeVideo,
  NavSection,
  SortOption,
  formatRelativeDate,
  formatViews,
} from './types';
import {
  AuthUserProfile,
  deleteUploadedVideo,
  fetchCurrentUserProfile,
  fetchVideos,
  getStoredHistory,
  getStoredWatchlist,
  incrementVideoView,
  postVideoComment,
  pushWatchHistory,
  saveStoredWatchlist,
  toggleServerWatchlist,
  toggleVideoLike,
} from './lib/api';
import { auth, logOut, signInWithGoogle } from './lib/firebase';
import { VideoThumbnail } from './components/VideoThumbnail';
import { WatchView } from './components/WatchView';
import { UploadStudio } from './components/UploadStudio';
import { IntroView } from './components/IntroView';

export default function App() {
  const [videos, setVideos] = useState<AnimeVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [showIntro, setShowIntro] = useState(true);
  const [section, setSection] = useState<NavSection>('home');
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('الكل');
  const [sortBy, setSortBy] = useState<SortOption>('latest');

  const [watchlist, setWatchlist] = useState<string[]>(() => getStoredWatchlist());
  const [historyIds, setHistoryIds] = useState<string[]>(() => getStoredHistory());

  const isOwner = Boolean(currentUser?.isOwner);

  const loadVideosData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await fetchVideos();
      setVideos(list);

      const params = new URLSearchParams(window.location.search);
      const watchId = params.get('watch');
      if (watchId && list.some((v) => v.id === watchId)) {
        setShowIntro(false);
        setActiveVideoId(watchId);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'تعذر تحميل مكتبة الفيديوهات.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVideosData();
  }, [loadVideosData]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!firebaseUser) {
        setCurrentUser(null);
        setAuthLoading(false);
        setWatchlist(getStoredWatchlist());
        return;
      }

      setAuthLoading(true);
      setAuthError(null);
      void fetchCurrentUserProfile()
        .then(({ user, watchlistIds }) => {
          setCurrentUser(user);
          setWatchlist(watchlistIds);
          saveStoredWatchlist(watchlistIds);
          return fetchVideos();
        })
        .then((refreshed) => {
          setVideos(refreshed);
        })
        .catch((err) => {
          setAuthError(err instanceof Error ? err.message : 'تعذر التحقق من حساب Google.');
          setCurrentUser(null);
        })
        .finally(() => {
          setAuthLoading(false);
        });
    });

    return () => unsubscribe();
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const message =
        err instanceof Error && err.message.includes('popup-closed-by-user')
          ? 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.'
          : 'تعذر تسجيل الدخول بحساب Google. يرجى المحاولة مرة أخرى.';
      setAuthError(message);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setCurrentUser(null);
    setAuthError(null);
    const refreshed = await fetchVideos().catch(() => null);
    if (refreshed) setVideos(refreshed);
  };

  const handleSwitchAccount = async () => {
    setAuthError(null);
    await logOut();
    await handleGoogleSignIn();
  };

  const activeVideo = useMemo(
    () => (activeVideoId ? videos.find((v) => v.id === activeVideoId) ?? null : null),
    [videos, activeVideoId]
  );

  const featuredVideo = useMemo(() => videos[0] ?? null, [videos]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = videos.filter((v) => {
      if (selectedGenre !== 'الكل' && v.genre !== selectedGenre) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.seriesTitle.toLowerCase().includes(q) ||
        v.creatorName.toLowerCase().includes(q) ||
        v.genre.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'popular') {
      list = [...list].sort((a, b) => b.views - a.views);
    } else if (sortBy === 'likes') {
      list = [...list].sort((a, b) => b.likes - a.likes);
    } else {
      list = [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return list;
  }, [videos, searchQuery, selectedGenre, sortBy]);

  const watchlistVideos = useMemo(
    () => videos.filter((v) => watchlist.includes(v.id)),
    [videos, watchlist]
  );

  const historyVideos = useMemo(
    () =>
      historyIds
        .map((id) => videos.find((v) => v.id === id))
        .filter((v): v is AnimeVideo => Boolean(v)),
    [videos, historyIds]
  );

  const platformMetrics = useMemo(() => {
    const totalViews = videos.reduce((sum, v) => sum + v.views, 0);
    const totalLikes = videos.reduce((sum, v) => sum + v.likes, 0);
    const totalComments = videos.reduce((sum, v) => sum + v.comments.length, 0);
    return {
      count: videos.length,
      views: totalViews,
      likes: totalLikes,
      comments: totalComments,
    };
  }, [videos]);

  const openVideo = (video: AnimeVideo) => {
    setShowIntro(false);
    setActiveVideoId(video.id);
    setHistoryIds(pushWatchHistory(video.id));
    window.scrollTo({ top: 0, behavior: 'smooth' });

    void incrementVideoView(video.id)
      .then(({ views }) => {
        setVideos((prev) => prev.map((v) => (v.id === video.id ? { ...v, views } : v)));
      })
      .catch(() => {});
  };

  const navigateTo = (next: NavSection) => {
    setShowIntro(false);
    setActiveVideoId(null);
    setSection(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleWatchlist = (videoId: string) => {
    const previous = watchlist;
    const optimistic = previous.includes(videoId)
      ? previous.filter((id) => id !== videoId)
      : [videoId, ...previous];

    setWatchlist(optimistic);
    saveStoredWatchlist(optimistic);

    if (currentUser) {
      void toggleServerWatchlist(videoId)
        .then(({ watchlistIds }) => {
          setWatchlist(watchlistIds);
          saveStoredWatchlist(watchlistIds);
        })
        .catch(() => {
          setWatchlist(previous);
          saveStoredWatchlist(previous);
        });
    }
  };

  const handleToggleLike = async (videoId: string) => {
    const { likes, isLiked } = await toggleVideoLike(videoId);
    setVideos((prev) => prev.map((v) => (v.id === videoId ? { ...v, likes, isLiked } : v)));
  };

  const handleAddComment = async (
    videoId: string,
    payload: { text: string; authorName?: string; timecodeSec?: number | null }
  ) => {
    const comment = await postVideoComment(videoId, payload);
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? {
              ...v,
              comments: [comment, ...v.comments],
              commentCount: v.commentCount + 1,
            }
          : v
      )
    );
  };

  const handleUploaded = (video: AnimeVideo) => {
    setVideos((prev) => [video, ...prev]);
  };

  const handleDeleteVideo = async (videoId: string) => {
    await deleteUploadedVideo(videoId);
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
    setWatchlist((prev) => {
      const next = prev.filter((id) => id !== videoId);
      saveStoredWatchlist(next);
      return next;
    });
  };

  if (showIntro) {
    return (
      <IntroView
        videos={videos}
        isAdmin={isOwner}
        onEnterPlatform={() => navigateTo('home')}
        onGoToUpload={() => navigateTo('studio')}
        onSelectVideo={openVideo}
      />
    );
  }

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-8 px-5 lg:px-10">
          {/* Zone 1: Platform Brand Logo */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            aria-label="stadio Do Anime — الصفحة الرئيسية"
            className="flex h-11 w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-black transition-opacity hover:opacity-90"
          >
            <img
              src="/assets/aistudio/stadio_Do_Anime_20261212_035438______441bd2ce.png"
              alt="stadio Do Anime للأنميات الذكاء الاصطناعي"
              className="h-full w-full scale-[1.15] object-cover object-[50%_57%]"
            />
          </button>

          {/* Zone 2: 4 Clean Single-Line Navigation Links */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden items-center gap-7 text-sm font-medium md:flex"
          >
            {(
              [
                { id: 'home', label: 'الرئيسية' },
                { id: 'explore', label: 'استكشف' },
                { id: 'watchlist', label: 'قائمتي' },
                {
                  id: 'studio',
                  label: isOwner ? 'استوديو الرفع' : 'لوحة المالك',
                },
              ] as const
            ).map((item) => {
              const isActive = !activeVideo && section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                    isActive ? 'text-white' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute inset-x-0 -bottom-[21px] h-0.5 bg-[#F87171]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA (Owner Upload or Owner Login) */}
          <button
            type="button"
            onClick={() => navigateTo('studio')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F87171] px-4 py-2 text-xs font-bold text-black transition-colors hover:bg-[#FCA5A5] whitespace-nowrap shrink-0"
          >
            {isOwner ? (
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isOwner ? 'رفع فيديو' : 'دخول المالك'}
          </button>
        </div>

        {/* Compact mobile navigation links */}
        <nav
          aria-label="التنقل للهاتف"
          className="flex items-center justify-around border-t border-white/8 px-3 py-2 text-xs font-medium md:hidden"
        >
          {(
            [
              { id: 'home', label: 'الرئيسية' },
              { id: 'explore', label: 'استكشف' },
              { id: 'watchlist', label: 'قائمتي' },
              { id: 'studio', label: isOwner ? 'الرفع' : 'المالك' },
            ] as const
          ).map((item) => {
            const isActive = !activeVideo && section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`px-2 py-1 whitespace-nowrap shrink-0 transition-colors ${
                  isActive ? 'font-bold text-[#F87171]' : 'text-neutral-400'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Area */}
      <main>
        {loading ? (
          <div className="mx-auto max-w-[1360px] px-5 py-16 lg:px-10">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="h-72 animate-pulse rounded-2xl bg-[#0D0D0D] lg:col-span-5" />
              <div className="h-72 animate-pulse rounded-2xl bg-[#0D0D0D] lg:col-span-7" />
            </div>
          </div>
        ) : loadError ? (
          <div className="mx-auto max-w-xl px-5 py-24 text-center">
            <p className="text-base font-semibold text-white">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadVideosData()}
              className="mt-4 rounded-lg bg-[#F87171] px-5 py-2.5 text-xs font-bold text-black hover:bg-[#FCA5A5]"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : activeVideo ? (
          <WatchView
            video={activeVideo}
            allVideos={videos}
            isAdmin={isOwner}
            adminName={currentUser?.displayName || 'stadio Do Anime'}
            isInWatchlist={watchlist.includes(activeVideo.id)}
            onBack={() => setActiveVideoId(null)}
            onSelectVideo={openVideo}
            onToggleLike={handleToggleLike}
            onToggleWatchlist={handleToggleWatchlist}
            onAddComment={handleAddComment}
            onDeleteVideo={handleDeleteVideo}
            onOpenUpload={() => navigateTo('studio')}
          />
        ) : section === 'studio' ? (
          <UploadStudio
            videos={videos}
            currentUser={currentUser}
            authLoading={authLoading}
            authError={authError}
            onSignIn={handleGoogleSignIn}
            onSignOut={handleSignOut}
            onSwitchAccount={handleSwitchAccount}
            onBackToHome={() => navigateTo('home')}
            onUploaded={handleUploaded}
            onSelectVideo={openVideo}
            onDeleteVideo={handleDeleteVideo}
          />
        ) : section === 'watchlist' ? (
          <section className="mx-auto max-w-[1360px] px-5 py-10 lg:px-10">
            <div className="mb-8 border-b border-white/10 pb-5">
              <h1 className="text-2xl font-bold text-white md:text-3xl">قائمتي وسجل المشاهدة</h1>
              <p className="mt-1 text-sm text-neutral-400">
                الحلقات المحفوظة للمشاهدة لاحقاً وآخر الفيديوهات التي شاهدتها على stadio Do Anime
              </p>
            </div>

            {watchlistVideos.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#0D0D0D] px-6 py-14 text-center">
                <Bookmark className="mx-auto h-7 w-7 text-neutral-500" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-white">قائمتك فارغة حالياً</p>
                <p className="mt-1 text-xs text-neutral-400">
                  اضغط على "أضف لقائمتي" أثناء تصفح أي فيديو لحفظه هنا.
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('explore')}
                  className="mt-5 rounded-lg bg-[#F87171] px-5 py-2.5 text-xs font-bold text-black hover:bg-[#FCA5A5]"
                >
                  تصفح المكتبة
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                {watchlistVideos.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    isSaved={true}
                    onOpen={() => openVideo(video)}
                    onToggleSave={() => handleToggleWatchlist(video.id)}
                  />
                ))}
              </div>
            )}

            {historyVideos.length > 0 && (
              <div className="mt-14 border-t border-white/10 pt-10">
                <div className="mb-6 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                  <h2 className="text-lg font-bold text-white">شاهدته مؤخراً</h2>
                </div>
                <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                  {historyVideos.slice(0, 6).map((video) => (
                    <VideoCard
                      key={video.id}
                      video={video}
                      isSaved={watchlist.includes(video.id)}
                      onOpen={() => openVideo(video)}
                      onToggleSave={() => handleToggleWatchlist(video.id)}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Split-Screen Editorial Hero (Home view only) */}
            {section === 'home' && featuredVideo && (
              <section className="mx-auto max-w-[1360px] px-5 pt-8 pb-10 lg:px-10 lg:pt-12">
                <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
                  {/* Editorial Copy Column */}
                  <div className="flex flex-col justify-between gap-6 lg:col-span-5">
                    <div className="space-y-4">
                      <p className="text-xs font-medium text-neutral-400">
                        العرض المميز · {featuredVideo.genre} · الحلقة {featuredVideo.episodeNumber}{' '}
                        · {featuredVideo.quality}
                      </p>

                      <h1
                        className="text-3xl font-extrabold leading-[1.2] tracking-tight text-white md:text-4xl lg:text-[42px]"
                        style={{ textWrap: 'balance' }}
                      >
                        {featuredVideo.title}
                      </h1>

                      <p className="max-w-xl text-sm leading-relaxed text-neutral-300 md:text-[15px]">
                        {featuredVideo.description}
                      </p>

                      <div className="flex items-center gap-2 text-xs text-neutral-400">
                        <span className="font-semibold text-neutral-200">
                          {featuredVideo.creatorName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{featuredVideo.language}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatViews(featuredVideo.views)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => openVideo(featuredVideo)}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#F87171] px-6 py-3 text-sm font-bold text-black transition-colors hover:bg-[#FCA5A5] whitespace-nowrap shrink-0"
                      >
                        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        شاهد الآن
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleWatchlist(featuredVideo.id)}
                        className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-black px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F87171]/60 hover:bg-[#F87171]/10 whitespace-nowrap shrink-0"
                      >
                        {watchlist.includes(featuredVideo.id) ? (
                          <BookmarkCheck className="h-4 w-4 text-[#F87171]" aria-hidden="true" />
                        ) : (
                          <Bookmark className="h-4 w-4" aria-hidden="true" />
                        )}
                        {watchlist.includes(featuredVideo.id) ? 'في قائمتي' : 'أضف لقائمتي'}
                      </button>
                    </div>
                  </div>

                  {/* Dominant 16:9 Media Frame */}
                  <div className="lg:col-span-7">
                    <button
                      type="button"
                      onClick={() => openVideo(featuredVideo)}
                      className="group relative block h-full min-h-[260px] w-full overflow-hidden rounded-2xl bg-[#0D0D0D] text-right ring-1 ring-white/12"
                      aria-label={`تشغيل ${featuredVideo.title}`}
                    >
                      <img
                        src={featuredVideo.thumbnailUrl}
                        alt={featuredVideo.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#F87171] text-black shadow-2xl transition-transform duration-200 group-hover:scale-105">
                          <Play className="h-6 w-6 fill-current -mr-0.5" aria-hidden="true" />
                        </span>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Full-Width 4-Column Quantitative Strip below Hero Split */}
                <div className="mt-10 grid grid-cols-2 gap-6 border-y border-white/10 py-6 sm:grid-cols-4">
                  <div>
                    <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                      {platformMetrics.count}
                    </p>
                    <p className="mt-1 text-xs text-neutral-400">فيديو وحلقة متاحة</p>
                  </div>
                  <div>
                    <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                      {platformMetrics.views.toLocaleString('en-US')}
                    </p>
                    <p className="mt-1 text-xs text-neutral-400">إجمالي المشاهدات</p>
                  </div>
                  <div>
                    <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                      {platformMetrics.likes.toLocaleString('en-US')}
                    </p>
                    <p className="mt-1 text-xs text-neutral-400">تفاعل وإعجاب</p>
                  </div>
                  <div>
                    <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                      1 GB
                    </p>
                    <p className="mt-1 text-xs text-neutral-400">حد الرفع المباشر للفيديو</p>
                  </div>
                </div>
              </section>
            )}

            {/* Browse & Filter Toolbar + Video Grid */}
            <section className="mx-auto max-w-[1360px] px-5 py-8 lg:px-10">
              <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-xl font-bold text-white md:text-2xl">
                    {section === 'explore' ? 'استكشف مكتبة Do Anime' : 'أحدث الحلقات والفيديوهات'}
                  </h2>
                </div>

                {/* Search + Sort controls */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative min-w-[230px] flex-1 sm:w-72 sm:flex-none">
                    <Search
                      className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-neutral-500"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث عن أنمي أو حلقة..."
                      aria-label="بحث في الفيديوهات"
                      className="w-full rounded-xl border border-white/12 bg-[#0D0D0D] py-2.5 pr-10 pl-4 text-xs text-white placeholder:text-neutral-500 focus:border-[#F87171] focus:outline-none"
                    />
                  </div>

                  <div className="inline-flex items-center gap-1 rounded-xl bg-[#0D0D0D] p-1 ring-1 ring-white/12">
                    <SlidersHorizontal
                      className="mx-2 h-3.5 w-3.5 text-neutral-500"
                      aria-hidden="true"
                    />
                    {(
                      [
                        { id: 'latest', label: 'الأحدث' },
                        { id: 'popular', label: 'الأكثر مشاهدة' },
                        { id: 'likes', label: 'الأعلى إعجاباً' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSortBy(opt.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          sortBy === opt.id
                            ? 'bg-[#F87171] text-black font-semibold'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interactive Genre Filter Tabs */}
              <div className="mb-8 flex items-center gap-1.5 overflow-x-auto pb-2">
                {ANIME_GENRES.map((genre) => {
                  const active = selectedGenre === genre;
                  return (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => setSelectedGenre(genre)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#F87171] text-black'
                          : 'bg-[#0D0D0D] text-neutral-400 ring-1 ring-white/10 hover:bg-[#171717] hover:text-white'
                      }`}
                    >
                      {genre}
                    </button>
                  );
                })}
              </div>

              {/* Video Grid */}
              {filteredVideos.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0D0D0D] px-6 py-16 text-center">
                  <Film className="mx-auto h-7 w-7 text-neutral-500" aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold text-white">
                    لا توجد فيديوهات مطابقة لبحثك
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">
                    جرّب تصنيفاً آخر أو تصفح جميع الحلقات المتاحة في المكتبة.
                  </p>
                  <div className="mt-5 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedGenre('الكل');
                      }}
                      className="rounded-lg bg-[#F87171] px-4 py-2 text-xs font-bold text-black hover:bg-[#FCA5A5]"
                    >
                      عرض الكل
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredVideos.map((video) => (
                    <VideoCard
                      key={video.id}
                      video={video}
                      isSaved={watchlist.includes(video.id)}
                      onOpen={() => openVideo(video)}
                      onToggleSave={() => handleToggleWatchlist(video.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="mt-16 border-t border-white/10">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-xs text-neutral-500 lg:px-10">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/stadio_Do_Anime_20261212_035438______441bd2ce.png"
              alt="stadio Do Anime"
              className="h-10 w-10 rounded-lg bg-black object-cover ring-1 ring-white/12"
            />
            <span className="font-brand text-sm font-bold text-white" dir="ltr">
              stadio Do <span className="text-[#F87171]">Anime</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>منصة رفع ومشاهدة أنميات الذكاء الاصطناعي</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => {
                setShowIntro(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="transition-colors hover:text-white"
            >
              الواجهة الافتتاحية
            </button>
            <button
              type="button"
              onClick={() => navigateTo('watchlist')}
              className="transition-colors hover:text-white"
            >
              قائمتي
            </button>
            <button
              type="button"
              onClick={() => navigateTo('studio')}
              className="transition-colors hover:text-white"
            >
              {isOwner ? 'استوديو الرفع (المالك)' : 'لوحة المالك'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

interface VideoCardProps {
  video: AnimeVideo;
  isSaved: boolean;
  onOpen: () => void;
  onToggleSave: () => void;
}

function VideoCard({ video, isSaved, onOpen, onToggleSave }: VideoCardProps) {
  return (
    <article className="group flex flex-col">
      <button
        type="button"
        onClick={onOpen}
        className="block w-full text-right focus:outline-none"
      >
        <VideoThumbnail
          src={video.thumbnailUrl}
          alt={video.title}
          durationSec={video.durationSec}
          episodeLabel={`ح ${video.episodeNumber} · ${video.quality}`}
        />
      </button>

      <div className="mt-3.5 flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 flex-1 text-right focus:outline-none"
        >
          <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-white transition-colors group-hover:text-[#FCA5A5]">
            {video.title}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-neutral-400">
            <span className="truncate font-medium text-neutral-300">{video.creatorName}</span>
            <span aria-hidden="true">·</span>
            <span>{video.genre}</span>
            <span aria-hidden="true">·</span>
            <span>{video.language}</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-neutral-500 tabular-nums">
            <span>{formatViews(video.views)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(video.createdAt)}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleSave}
          aria-label={isSaved ? 'إزالة من قائمتي' : 'حفظ في قائمتي'}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
            isSaved
              ? 'bg-[#F87171]/18 text-[#F87171]'
              : 'text-neutral-500 hover:bg-white/10 hover:text-white'
          }`}
        >
          {isSaved ? (
            <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Bookmark className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </article>
  );
}
