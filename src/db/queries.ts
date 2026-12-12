import crypto from 'node:crypto';
import { and, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { comments, users, videoLikes, videos, watchlistItems } from './schema.ts';
import type { AnimeVideo, ShowcaseSubtitle, VideoComment } from '../types.ts';

let seedCompleted = false;
let seedInFlight: Promise<void> | null = null;

function parseShowcaseSubtitles(raw: string | null): ShowcaseSubtitle[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return undefined;
    return parsed.filter(
      (item): item is ShowcaseSubtitle =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.start === 'number' &&
        typeof item.end === 'number' &&
        typeof item.text === 'string'
    );
  } catch {
    return undefined;
  }
}

function buildSeedRows() {
  const now = Date.now();
  const seedVideos = [
    {
      id: 'do-ep-ronin-01',
      title: 'نصل الغسق فوق معبد المطر — الحلقة الأولى',
      seriesTitle: 'نصل الغسق',
      description:
        'في ليلة خريفية ممطرة فوق أسطح إيدو القديمة، يعود الساموراي المنفي كينجي لحماية المعبد الأخير قبل أن ينطفئ الفانوس القرمزي. عمل أنمي سينمائي بتركيز بصري فائق على الإضاءة والموسيقى.',
      genre: 'أكشن',
      episodeNumber: 1,
      seasonNumber: 1,
      language: 'مترجم عربي',
      quality: '4K',
      durationSec: 1455,
      thumbnailUrl: '/assets/images/hero_anime_blade_1797041075860.jpg',
      videoUrl: null,
      mediaFilename: null,
      thumbFilename: null,
      isShowcase: true,
      showcaseSubtitlesJson: JSON.stringify([
        { start: 0, end: 5, text: 'عندما تتساقط أوراق القيقب تحت المطر، لا يُغمد السيف.' },
        { start: 5, end: 11, text: 'كينجي: لم أعد إلى هذا المعبد بحثاً عن المجد... بل لأفي بوعد قديم.' },
        { start: 11, end: 18, text: 'الفوانيس تضيء الطريق نحو البوابة الشمالية — المعركة تبدأ عند الفجر.' },
        { start: 18, end: 26, text: 'يمكن لمالك المنصة رفع حلقات MP4 وWebM حتى 1 جيجابايت من لوحة المالك.' },
      ]),
      creatorName: 'stadio Do Anime',
      creatorHandle: '@stadio_do_anime',
      ownerUserId: null,
      views: 128450,
      likesCount: 9420,
      createdAt: new Date(now - 1000 * 60 * 60 * 14),
    },
    {
      id: 'do-ep-skyship-04',
      title: 'رحلة السفينة أركاديا فوق جزر السحاب',
      seriesTitle: 'سجلات السماء الزمردية',
      description:
        'تبحر السفينة النحاسية أركاديا عبر الغيوم الذهبية بحثاً عن البوصلة المفقودة التي تربط الجزر العائمة قبل هبوب عاصفة الاعتدال.',
      genre: 'مغامرة',
      episodeNumber: 4,
      seasonNumber: 1,
      language: 'مترجم عربي',
      quality: '1080p',
      durationSec: 1420,
      thumbnailUrl: '/assets/images/thumb_anime_skyship_1797041076857.jpg',
      videoUrl: null,
      mediaFilename: null,
      thumbFilename: null,
      isShowcase: true,
      showcaseSubtitlesJson: JSON.stringify([
        { start: 0, end: 6, text: 'ارفعوا الأشرعة! التيار الذهبي يتجه مباشرة نحو الجزر الشرقية.' },
        { start: 6, end: 13, text: 'على ارتفاع أربعة آلاف متر، لا توجد خرائط... فقط شجاعة الطاقم.' },
        { start: 13, end: 22, text: 'انظروا إلى الشلالات المعلقة في الأفق — وصلنا أخيراً إلى أركاديا.' },
      ]),
      creatorName: 'stadio Do Anime',
      creatorHandle: '@stadio_do_anime',
      ownerUserId: null,
      views: 84310,
      likesCount: 6180,
      createdAt: new Date(now - 1000 * 60 * 60 * 28),
    },
    {
      id: 'do-ep-mecha-08',
      title: 'تفعيل الوحدة 08 داخل الحظيرة الجوفية',
      seriesTitle: 'حراس الفولاذ الصامت',
      description:
        'بعد عشر سنوات من السكون، يضطر مهندسو القطاع السابع إلى تشغيل الحارس الميكانيكي 08 لإيقاف الإشارة القادمة من المدار المنخفض.',
      genre: 'ميكا',
      episodeNumber: 8,
      seasonNumber: 2,
      language: 'مترجم عربي',
      quality: '4K',
      durationSec: 1510,
      thumbnailUrl: '/assets/images/thumb_anime_mecha_1797041077516.jpg',
      videoUrl: null,
      mediaFilename: null,
      thumbFilename: null,
      isShowcase: true,
      showcaseSubtitlesJson: JSON.stringify([
        { start: 0, end: 6, text: 'جميع المهندسين غادروا الجسر السفلي — بدء تسلسل الطاقة للوحدة 08.' },
        { start: 6, end: 14, text: 'التوازن الهيدروليكي مستقر... البوابات العلوية تفتح الآن.' },
        { start: 14, end: 22, text: 'الحارس يستيقظ للمرة الأولى منذ عقد كامل.' },
      ]),
      creatorName: 'stadio Do Anime',
      creatorHandle: '@stadio_do_anime',
      ownerUserId: null,
      views: 96720,
      likesCount: 7340,
      createdAt: new Date(now - 1000 * 60 * 60 * 44),
    },
    {
      id: 'do-ep-shrine-02',
      title: 'درج اليراعات وبوابة الغابة القديمة',
      seriesTitle: 'همس التوري',
      description:
        'تكتشف هانا ممراً حجرياً قديماً مضاءً باليراعات في غابة الأرز خلف قريتها، حيث تلتقي ذكريات الصيف الماضي بأساطير الجبل الهادئة.',
      genre: 'شريحة من الحياة',
      episodeNumber: 2,
      seasonNumber: 1,
      language: 'مترجم عربي',
      quality: '1080p',
      durationSec: 1380,
      thumbnailUrl: '/assets/images/thumb_anime_shrine_1797041077223.jpg',
      videoUrl: null,
      mediaFilename: null,
      thumbFilename: null,
      isShowcase: true,
      showcaseSubtitlesJson: JSON.stringify([
        { start: 0, end: 6, text: 'كلما صعدت درجة أخرى، ازداد توهج اليراعات بين أشجار الأرز.' },
        { start: 6, end: 14, text: 'قالت جدتي إن من يسمع جرس المعبد عند الغسق يستطيع توديع ما يثقل قلبه.' },
      ]),
      creatorName: 'stadio Do Anime',
      creatorHandle: '@stadio_do_anime',
      ownerUserId: null,
      views: 61900,
      likesCount: 5210,
      createdAt: new Date(now - 1000 * 60 * 60 * 72),
    },
    {
      id: 'do-ep-alchemy-06',
      title: 'المخطوطة المحظورة في مكتبة الأسطرلاب',
      seriesTitle: 'أكاديمية الفلك السري',
      description:
        'يتسلل تلميذ الأرشيف إلى القاعة الدائرية العليا لفك شيفرة مخطوطة قديمة تشرح حركة النجوم المنسية قبل أن يكتشف المجلس الأعلى اختفاءها.',
      genre: 'خيال',
      episodeNumber: 6,
      seasonNumber: 1,
      language: 'مدبلج عربي',
      quality: '1080p',
      durationSec: 1440,
      thumbnailUrl: '/assets/images/thumb_anime_alchemy_1797041079004.jpg',
      videoUrl: null,
      mediaFilename: null,
      thumbFilename: null,
      isShowcase: true,
      showcaseSubtitlesJson: JSON.stringify([
        { start: 0, end: 6, text: 'عندما تصطف حلقات الأسطرلاب مع ضوء الغروب، تظهر الحروف المخفية.' },
        { start: 6, end: 14, text: 'هذه ليست مجرد تعويذة... إنها خريطة العصر الأول بأكمله.' },
      ]),
      creatorName: 'stadio Do Anime',
      creatorHandle: '@stadio_do_anime',
      ownerUserId: null,
      views: 74580,
      likesCount: 5890,
      createdAt: new Date(now - 1000 * 60 * 60 * 96),
    },
    {
      id: 'do-ep-drift-11',
      title: 'منعطف الضباب — تحدي منتصف الليل الجبلي',
      seriesTitle: 'أسفلت الخريف',
      description:
        'في سباق نزول حاسم على طريق جبلي مبلل بأوراق الخريف، يختبر تاكومي حدود التماسك في المنعطف الحادي عشر أمام خصمه الأسرع هذا الموسم.',
      genre: 'رياضة وسباقات',
      episodeNumber: 11,
      seasonNumber: 1,
      language: 'مترجم عربي',
      quality: '4K',
      durationSec: 1395,
      thumbnailUrl: '/assets/images/thumb_anime_drift_1797041079052.jpg',
      videoUrl: null,
      mediaFilename: null,
      thumbFilename: null,
      isShowcase: true,
      showcaseSubtitlesJson: JSON.stringify([
        { start: 0, end: 6, text: 'الإسفلت مبلل تماماً — خطأ واحد في المنعطف القادم يعني انتهاء السباق.' },
        { start: 6, end: 14, text: 'انخفضت سرعة الدوران... الآن! انزلاق مثالي عبر الضباب!' },
      ]),
      creatorName: 'stadio Do Anime',
      creatorHandle: '@stadio_do_anime',
      ownerUserId: null,
      views: 112340,
      likesCount: 8870,
      createdAt: new Date(now - 1000 * 60 * 60 * 120),
    },
  ];

  const seedComments = [
    {
      id: 'c-seed-1',
      videoId: 'do-ep-ronin-01',
      userId: null,
      authorName: 'عمر السالم',
      text: 'الألوان ورسم المطر على السقف في المشهد الافتتاحي مذهل فعلاً!',
      timecodeSec: 14,
      createdAt: new Date(now - 1000 * 60 * 60 * 5),
    },
    {
      id: 'c-seed-2',
      videoId: 'do-ep-ronin-01',
      userId: null,
      authorName: 'سارة الحربي',
      text: 'بانتظار الحلقة الثانية بفارغ الصبر، الترجمة دقيقة جداً.',
      timecodeSec: null,
      createdAt: new Date(now - 1000 * 60 * 60 * 2),
    },
    {
      id: 'c-seed-3',
      videoId: 'do-ep-skyship-04',
      userId: null,
      authorName: 'يوسف منصور',
      text: 'أجواء المغامرة والسفن الطائرة تعيد ذكريات الأفلام الكلاسيكية.',
      timecodeSec: 45,
      createdAt: new Date(now - 1000 * 60 * 60 * 9),
    },
  ];

  return { seedVideos, seedComments };
}

export async function ensureSeedVideosIfEmpty(): Promise<void> {
  if (seedCompleted) return;
  if (seedInFlight) {
    await seedInFlight;
    return;
  }

  seedInFlight = (async () => {
    const [{ total }] = await db.select({ total: count() }).from(videos);
    if (Number(total) === 0) {
      const { seedVideos, seedComments } = buildSeedRows();
      await db.insert(videos).values(seedVideos).onConflictDoNothing();
      await db.insert(comments).values(seedComments).onConflictDoNothing();
    }
    seedCompleted = true;
  })();

  try {
    await seedInFlight;
  } finally {
    seedInFlight = null;
  }
}

function mapVideoRow(
  row: typeof videos.$inferSelect,
  rowComments: VideoComment[],
  likedVideoIds: Set<string>
): AnimeVideo {
  return {
    id: row.id,
    title: row.title,
    seriesTitle: row.seriesTitle,
    description: row.description,
    genre: row.genre,
    episodeNumber: row.episodeNumber,
    seasonNumber: row.seasonNumber,
    language: row.language,
    quality: row.quality,
    durationSec: row.durationSec,
    thumbnailUrl: row.thumbnailUrl,
    videoUrl: row.videoUrl,
    mediaFilename: row.mediaFilename,
    thumbFilename: row.thumbFilename,
    isShowcase: row.isShowcase,
    showcaseSubtitles: parseShowcaseSubtitles(row.showcaseSubtitlesJson),
    creatorName: row.creatorName,
    creatorHandle: row.creatorHandle,
    creatorId: row.ownerUserId !== null ? String(row.ownerUserId) : 'owner',
    views: row.views,
    likes: row.likesCount,
    isLiked: likedVideoIds.has(row.id),
    commentCount: rowComments.length,
    comments: rowComments,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function upsertUser(input: {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string | null;
  role: 'owner' | 'viewer';
}) {
  try {
    const [row] = await db
      .insert(users)
      .values({
        uid: input.uid,
        email: input.email,
        displayName: input.displayName,
        photoUrl: input.photoUrl ?? null,
        role: input.role,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: input.email,
          displayName: input.displayName,
          photoUrl: input.photoUrl ?? null,
          role: input.role,
        },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Failed to upsert user:', error);
    throw new Error('تعذر تحديث بيانات الحساب.', { cause: error });
  }
}

export async function listVideos(params: {
  q?: string;
  genre?: string;
  sort?: string;
  likerKey: string;
}): Promise<AnimeVideo[]> {
  try {
    await ensureSeedVideosIfEmpty();

    const conditions = [];
    if (params.genre && params.genre !== 'الكل') {
      conditions.push(eq(videos.genre, params.genre));
    }
    if (params.q) {
      const pattern = `%${params.q}%`;
      conditions.push(
        or(
          ilike(videos.title, pattern),
          ilike(videos.seriesTitle, pattern),
          ilike(videos.description, pattern),
          ilike(videos.creatorName, pattern),
          ilike(videos.genre, pattern)
        )
      );
    }

    const orderByCol =
      params.sort === 'popular'
        ? desc(videos.views)
        : params.sort === 'likes'
          ? desc(videos.likesCount)
          : desc(videos.createdAt);

    const videoRows =
      conditions.length > 0
        ? await db
            .select()
            .from(videos)
            .where(and(...conditions))
            .orderBy(orderByCol)
        : await db.select().from(videos).orderBy(orderByCol);

    if (videoRows.length === 0) return [];

    const videoIds = videoRows.map((v) => v.id);

    const [commentRows, likeRows] = await Promise.all([
      db
        .select()
        .from(comments)
        .where(inArray(comments.videoId, videoIds))
        .orderBy(desc(comments.createdAt)),
      db
        .select({ videoId: videoLikes.videoId })
        .from(videoLikes)
        .where(and(eq(videoLikes.likerKey, params.likerKey), inArray(videoLikes.videoId, videoIds))),
    ]);

    const commentsByVideo = new Map<string, VideoComment[]>();
    for (const c of commentRows) {
      const list = commentsByVideo.get(c.videoId) ?? [];
      list.push({
        id: c.id,
        authorName: c.authorName,
        authorId: c.userId !== null ? String(c.userId) : null,
        text: c.text,
        timecodeSec: c.timecodeSec,
        createdAt: c.createdAt.toISOString(),
      });
      commentsByVideo.set(c.videoId, list);
    }

    const likedSet = new Set(likeRows.map((r) => r.videoId));
    return videoRows.map((row) => mapVideoRow(row, commentsByVideo.get(row.id) ?? [], likedSet));
  } catch (error) {
    console.error('Failed to list videos:', error);
    throw new Error('تعذر تحميل مكتبة الفيديوهات.', { cause: error });
  }
}

export async function getVideoById(id: string, likerKey: string): Promise<AnimeVideo | null> {
  try {
    await ensureSeedVideosIfEmpty();

    const [row] = await db.select().from(videos).where(eq(videos.id, id)).limit(1);
    if (!row) return null;

    const [commentRows, likeRows] = await Promise.all([
      db.select().from(comments).where(eq(comments.videoId, id)).orderBy(desc(comments.createdAt)),
      db
        .select({ videoId: videoLikes.videoId })
        .from(videoLikes)
        .where(and(eq(videoLikes.videoId, id), eq(videoLikes.likerKey, likerKey)))
        .limit(1),
    ]);

    const mappedComments: VideoComment[] = commentRows.map((c) => ({
      id: c.id,
      authorName: c.authorName,
      authorId: c.userId !== null ? String(c.userId) : null,
      text: c.text,
      timecodeSec: c.timecodeSec,
      createdAt: c.createdAt.toISOString(),
    }));

    const likedSet = new Set(likeRows.map((r) => r.videoId));
    return mapVideoRow(row, mappedComments, likedSet);
  } catch (error) {
    console.error('Failed to fetch video by ID:', error);
    throw new Error('تعذر جلب بيانات الفيديو.', { cause: error });
  }
}

export async function getVideoCount(): Promise<number> {
  try {
    const [{ total }] = await db.select({ total: count() }).from(videos);
    return Number(total);
  } catch (error) {
    console.error('Failed to count videos:', error);
    throw new Error('تعذر حساب عدد الفيديوهات.', { cause: error });
  }
}

export interface CreateVideoInput {
  title: string;
  seriesTitle: string;
  description: string;
  genre: string;
  episodeNumber: number;
  seasonNumber: number;
  language: string;
  quality: string;
  durationSec: number;
  thumbnailUrl: string;
  videoUrl: string;
  mediaFilename: string | null;
  thumbFilename: string | null;
  creatorName: string;
  ownerUserId: number;
}

export async function createVideo(input: CreateVideoInput): Promise<AnimeVideo> {
  try {
    const id = `do-${crypto.randomUUID().slice(0, 10)}`;
    const [inserted] = await db
      .insert(videos)
      .values({
        id,
        title: input.title,
        seriesTitle: input.seriesTitle,
        description: input.description,
        genre: input.genre,
        episodeNumber: input.episodeNumber,
        seasonNumber: input.seasonNumber,
        language: input.language,
        quality: input.quality,
        durationSec: input.durationSec,
        thumbnailUrl: input.thumbnailUrl,
        videoUrl: input.videoUrl,
        mediaFilename: input.mediaFilename,
        thumbFilename: input.thumbFilename,
        isShowcase: false,
        showcaseSubtitlesJson: null,
        creatorName: input.creatorName,
        creatorHandle: '@stadio_do_anime',
        ownerUserId: input.ownerUserId,
        views: 1,
        likesCount: 0,
      })
      .returning();

    return mapVideoRow(inserted, [], new Set());
  } catch (error) {
    console.error('Failed to create video:', error);
    throw new Error('تعذر حفظ الفيديو في قاعدة البيانات.', { cause: error });
  }
}

export async function deleteVideo(
  id: string
): Promise<{ mediaFilename: string | null; thumbFilename: string | null } | null> {
  try {
    const [deleted] = await db
      .delete(videos)
      .where(eq(videos.id, id))
      .returning({
        mediaFilename: videos.mediaFilename,
        thumbFilename: videos.thumbFilename,
      });
    return deleted ?? null;
  } catch (error) {
    console.error('Failed to delete video:', error);
    throw new Error('تعذر حذف الفيديو.', { cause: error });
  }
}

export async function incrementViews(id: string): Promise<number | null> {
  try {
    const [updated] = await db
      .update(videos)
      .set({ views: sql`${videos.views} + 1` })
      .where(eq(videos.id, id))
      .returning({ views: videos.views });
    return updated ? updated.views : null;
  } catch (error) {
    console.error('Failed to increment video views:', error);
    throw new Error('تعذر تحديث عدد المشاهدات.', { cause: error });
  }
}

export async function toggleLike(
  videoId: string,
  likerKey: string
): Promise<{ likes: number; isLiked: boolean } | null> {
  try {
    return await db.transaction(async (tx) => {
      const [existingVideo] = await tx
        .select({ id: videos.id, likesCount: videos.likesCount })
        .from(videos)
        .where(eq(videos.id, videoId))
        .limit(1);

      if (!existingVideo) return null;

      const [existingLike] = await tx
        .select({ id: videoLikes.id })
        .from(videoLikes)
        .where(and(eq(videoLikes.videoId, videoId), eq(videoLikes.likerKey, likerKey)))
        .limit(1);

      if (existingLike) {
        await tx.delete(videoLikes).where(eq(videoLikes.id, existingLike.id));
        const [updated] = await tx
          .update(videos)
          .set({ likesCount: sql`GREATEST(0, ${videos.likesCount} - 1)` })
          .where(eq(videos.id, videoId))
          .returning({ likesCount: videos.likesCount });
        return { likes: updated.likesCount, isLiked: false };
      }

      await tx.insert(videoLikes).values({ videoId, likerKey }).onConflictDoNothing();
      const [updated] = await tx
        .update(videos)
        .set({ likesCount: sql`${videos.likesCount} + 1` })
        .where(eq(videos.id, videoId))
        .returning({ likesCount: videos.likesCount });
      return { likes: updated.likesCount, isLiked: true };
    });
  } catch (error) {
    console.error('Failed to toggle video like:', error);
    throw new Error('تعذر تحديث الإعجاب.', { cause: error });
  }
}

export async function addComment(input: {
  videoId: string;
  userId: number | null;
  authorName: string;
  text: string;
  timecodeSec: number | null;
}): Promise<VideoComment | null> {
  try {
    const [existingVideo] = await db
      .select({ id: videos.id })
      .from(videos)
      .where(eq(videos.id, input.videoId))
      .limit(1);

    if (!existingVideo) return null;

    const id = `c-${crypto.randomUUID().slice(0, 10)}`;
    const [inserted] = await db
      .insert(comments)
      .values({
        id,
        videoId: input.videoId,
        userId: input.userId,
        authorName: input.authorName,
        text: input.text,
        timecodeSec: input.timecodeSec,
      })
      .returning();

    return {
      id: inserted.id,
      authorName: inserted.authorName,
      authorId: inserted.userId !== null ? String(inserted.userId) : null,
      text: inserted.text,
      timecodeSec: inserted.timecodeSec,
      createdAt: inserted.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Failed to add comment:', error);
    throw new Error('تعذر إضافة التعليق.', { cause: error });
  }
}

export async function getUserWatchlistVideoIds(userId: number): Promise<string[]> {
  try {
    const rows = await db
      .select({ videoId: watchlistItems.videoId })
      .from(watchlistItems)
      .where(eq(watchlistItems.userId, userId))
      .orderBy(desc(watchlistItems.createdAt));
    return rows.map((r) => r.videoId);
  } catch (error) {
    console.error('Failed to get user watchlist:', error);
    throw new Error('تعذر تحميل قائمة المشاهدة.', { cause: error });
  }
}

export async function toggleUserWatchlist(
  userId: number,
  videoId: string
): Promise<{ saved: boolean; watchlistIds: string[] } | null> {
  try {
    const [existingVideo] = await db
      .select({ id: videos.id })
      .from(videos)
      .where(eq(videos.id, videoId))
      .limit(1);

    if (!existingVideo) return null;

    const [existingItem] = await db
      .select({ id: watchlistItems.id })
      .from(watchlistItems)
      .where(and(eq(watchlistItems.userId, userId), eq(watchlistItems.videoId, videoId)))
      .limit(1);

    let saved = false;
    if (existingItem) {
      await db.delete(watchlistItems).where(eq(watchlistItems.id, existingItem.id));
      saved = false;
    } else {
      await db
        .insert(watchlistItems)
        .values({ userId, videoId })
        .onConflictDoNothing();
      saved = true;
    }

    const watchlistIds = await getUserWatchlistVideoIds(userId);
    return { saved, watchlistIds };
  } catch (error) {
    console.error('Failed to toggle user watchlist:', error);
    throw new Error('تعذر تحديث قائمة المشاهدة.', { cause: error });
  }
}
