import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import {
  addComment,
  createVideo,
  deleteVideo,
  getUserWatchlistVideoIds,
  getVideoById,
  getVideoCount,
  incrementViews,
  listVideos,
  toggleLike,
  toggleUserWatchlist,
  upsertUser,
} from './src/db/queries.ts';
import {
  isOwnerEmail,
  optionalAuth,
  requireAuth,
  requireOwner,
} from './src/middleware/auth.ts';
import type { AuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const UPLOADS_CHUNKS_DIR = path.resolve(UPLOADS_DIR, '.chunks');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_CHUNKS_DIR, { recursive: true });

const MAX_VIDEO_BYTES = 1024 * 1024 * 1024; // 1 GB
const MAX_CHUNK_BYTES = 10 * 1024 * 1024; // 10 MB per chunk safety cap
const CHUNK_SESSION_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

const ALLOWED_GENRES = [
  'أكشن',
  'خيال',
  'ميكا',
  'غموض',
  'شريحة من الحياة',
  'رياضة وسباقات',
  'مغامرة',
  'دراما',
];

const ALLOWED_LANGUAGES = ['مترجم عربي', 'مدبلج عربي', 'ياباني أصلي'];
const ALLOWED_QUALITIES = ['4K', '1080p', '720p'];

const VIDEO_MIME_EXT: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'video/x-m4v': '.m4v',
};

const IMAGE_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const EXT_CONTENT_TYPE: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const FALLBACK_THUMBS = [
  '/assets/images/hero_anime_blade_1797041075860.jpg',
  '/assets/images/thumb_anime_skyship_1797041076857.jpg',
  '/assets/images/thumb_anime_mecha_1797041077516.jpg',
  '/assets/images/thumb_anime_shrine_1797041077223.jpg',
  '/assets/images/thumb_anime_alchemy_1797041079004.jpg',
  '/assets/images/thumb_anime_drift_1797041079052.jpg',
];

function isSafeExternalMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getLikerKey(req: AuthRequest): string {
  if (req.user?.uid) {
    return `uid:${req.user.uid}`;
  }
  const raw = typeof req.headers['x-client-id'] === 'string' ? req.headers['x-client-id'] : '';
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned ? `guest:${cleaned}` : 'guest:anonymous';
}

async function syncDecodedUser(req: AuthRequest) {
  const decoded = req.user;
  if (!decoded) return null;
  const email = (decoded.email || '').trim().toLowerCase();
  const isOwner = isOwnerEmail(email);
  const displayName =
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    (isOwner ? 'stadio Do Anime' : email.split('@')[0] || 'مشاهد Do Anime');

  const dbUser = await upsertUser({
    uid: decoded.uid,
    email,
    displayName: displayName.slice(0, 80),
    photoUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
    role: isOwner ? 'owner' : 'viewer',
  });

  return { dbUser, isOwner };
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext =
      file.fieldname === 'video'
        ? VIDEO_MIME_EXT[file.mimetype]
        : IMAGE_MIME_EXT[file.mimetype];
    if (!ext) {
      cb(new Error('نوع الملف غير مدعوم'), '');
      return;
    }
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: 1024 * 1024 * 1024, // 1 GB max
    files: 2,
  },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === 'video' && VIDEO_MIME_EXT[file.mimetype]) {
      cb(null, true);
      return;
    }
    if (file.fieldname === 'thumbnail' && IMAGE_MIME_EXT[file.mimetype]) {
      cb(null, true);
      return;
    }
    cb(new Error('صيغة الملف غير مدعومة. الصيغ المسموحة: MP4, WebM, MOV للفيديو و JPG, PNG, WebP للصورة.'));
  },
});

const chunkMemoryMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_CHUNK_BYTES,
    files: 1,
  },
});

interface ChunkUploadMeta {
  uploadId: string;
  ownerUid: string;
  ext: string;
  totalSize: number;
  totalChunks: number;
  createdAt: number;
}

function getConfinedChunkDir(uploadId: string): string | null {
  if (!/^[a-f0-9-]{36}$/.test(uploadId)) return null;
  const resolved = path.resolve(UPLOADS_CHUNKS_DIR, uploadId);
  if (!resolved.startsWith(UPLOADS_CHUNKS_DIR + path.sep)) return null;
  return resolved;
}

function cleanupExpiredChunkSessions(): void {
  try {
    const now = Date.now();
    for (const entry of fs.readdirSync(UPLOADS_CHUNKS_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = path.resolve(UPLOADS_CHUNKS_DIR, entry.name);
      if (!dir.startsWith(UPLOADS_CHUNKS_DIR + path.sep)) continue;
      const stat = fs.statSync(dir);
      if (now - stat.mtimeMs > CHUNK_SESSION_TTL_MS) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}

async function assembleChunksToFile(
  chunkDir: string,
  totalChunks: number,
  targetPath: string
): Promise<number> {
  let assembledBytes = 0;
  const writeStream = fs.createWriteStream(targetPath, { flags: 'wx' });

  try {
    for (let i = 0; i < totalChunks; i += 1) {
      const chunkPath = path.resolve(chunkDir, `chunk_${String(i).padStart(6, '0')}`);
      if (!chunkPath.startsWith(chunkDir + path.sep) || !fs.existsSync(chunkPath)) {
        throw new Error(`الجزء رقم ${i + 1} مفقود من الرفع.`);
      }
      const stat = fs.statSync(chunkPath);
      assembledBytes += stat.size;
      if (assembledBytes > MAX_VIDEO_BYTES) {
        throw new Error('الحد الأقصى لحجم الفيديو هو 1 جيجابايت.');
      }

      await new Promise<void>((resolve, reject) => {
        const readStream = fs.createReadStream(chunkPath);
        readStream.on('error', reject);
        readStream.on('data', (chunk) => {
          if (!writeStream.write(chunk)) {
            readStream.pause();
            writeStream.once('drain', () => readStream.resume());
          }
        });
        readStream.on('end', () => resolve());
      });
    }

    await new Promise<void>((resolve, reject) => {
      writeStream.once('error', reject);
      writeStream.end(() => resolve());
    });
    return assembledBytes;
  } catch (err) {
    writeStream.destroy();
    if (fs.existsSync(targetPath)) {
      try {
        fs.unlinkSync(targetPath);
      } catch {
        // ignore
      }
    }
    throw err;
  }
}

function cleanupUploadedFiles(files: Record<string, Express.Multer.File[]> | undefined): void {
  if (!files) return;
  for (const list of Object.values(files)) {
    for (const file of list) {
      try {
        const resolved = path.resolve(file.path);
        if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
          fs.unlinkSync(resolved);
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Authenticated User Profile + PostgreSQL Watchlist Sync
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const synced = await syncDecodedUser(req);
      if (!synced) {
        res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
        return;
      }

      const watchlistIds = await getUserWatchlistVideoIds(synced.dbUser.id);
      res.json({
        user: {
          id: synced.dbUser.id,
          uid: synced.dbUser.uid,
          email: synced.dbUser.email,
          displayName: synced.dbUser.displayName,
          photoUrl: synced.dbUser.photoUrl,
          role: synced.dbUser.role,
          isOwner: synced.isOwner,
        },
        watchlistIds,
      });
    } catch (error) {
      console.error('GET /api/auth/me failed:', error);
      res.status(500).json({ error: 'تعذر التحقق من بيانات الحساب.' });
    }
  });

  // Public Video Listing & Search (PostgreSQL)
  app.get('/api/videos', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const likerKey = getLikerKey(req);
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const genre = typeof req.query.genre === 'string' ? req.query.genre.trim() : '';
      const sort = typeof req.query.sort === 'string' ? req.query.sort : 'latest';

      const items = await listVideos({ q, genre, sort, likerKey });
      res.json({
        videos: items,
        genres: ALLOWED_GENRES,
      });
    } catch (error) {
      console.error('GET /api/videos failed:', error);
      res.status(500).json({ error: 'تعذر تحميل مكتبة الفيديوهات.' });
    }
  });

  app.get('/api/videos/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const likerKey = getLikerKey(req);
      const video = await getVideoById(req.params.id, likerKey);
      if (!video) {
        res.status(404).json({ error: 'الفيديو غير موجود.' });
        return;
      }
      res.json({ video });
    } catch (error) {
      console.error('GET /api/videos/:id failed:', error);
      res.status(500).json({ error: 'تعذر جلب بيانات الفيديو.' });
    }
  });

  // OWNER-ONLY Multipart Video + Thumbnail Upload (requireOwner runs BEFORE multer writes to disk)
  app.post(
    '/api/videos/upload',
    requireOwner,
    (req: Request, res: Response, next: NextFunction) => {
      uploadMiddleware.fields([
        { name: 'video', maxCount: 1 },
        { name: 'thumbnail', maxCount: 1 },
      ])(req, res, (err: unknown) => {
        if (err) {
          const isSizeErr =
            typeof err === 'object' &&
            err !== null &&
            'code' in err &&
            (err as { code?: string }).code === 'LIMIT_FILE_SIZE';
          const message = isSizeErr
            ? 'الحد الأقصى لحجم الفيديو هو 1 جيجابايت.'
            : err instanceof Error
              ? err.message
              : 'فشل رفع الملف.';
          res.status(400).json({ error: message });
          return;
        }
        next();
      });
    },
    async (req: AuthRequest, res: Response) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const videoFile = files?.video?.[0];
      const thumbFile = files?.thumbnail?.[0];

      try {
        const synced = await syncDecodedUser(req);
        if (!synced || !synced.isOwner) {
          cleanupUploadedFiles(files);
          res.status(403).json({ error: 'رفع الفيديوهات متاح لمالك المنصة فقط.' });
          return;
        }

        const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const seriesTitle = typeof req.body?.seriesTitle === 'string' ? req.body.seriesTitle.trim() : '';
        const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
        const genre = typeof req.body?.genre === 'string' ? req.body.genre.trim() : 'أكشن';
        const language = typeof req.body?.language === 'string' ? req.body.language.trim() : 'مترجم عربي';
        const quality = typeof req.body?.quality === 'string' ? req.body.quality.trim() : '1080p';
        const episodeNumber = Math.max(1, Math.min(9999, Number(req.body?.episodeNumber) || 1));
        const seasonNumber = Math.max(1, Math.min(99, Number(req.body?.seasonNumber) || 1));
        const durationSec = Math.max(1, Math.min(36000, Math.round(Number(req.body?.durationSec) || 120)));
        const externalUrl = typeof req.body?.externalUrl === 'string' ? req.body.externalUrl.trim() : '';
        const creatorNameInput = typeof req.body?.creatorName === 'string' ? req.body.creatorName.trim() : '';

        if (title.length < 2 || title.length > 120) {
          cleanupUploadedFiles(files);
          res.status(400).json({ error: 'عنوان الفيديو يجب أن يكون بين حرفين و120 حرفاً.' });
          return;
        }

        if (!videoFile && !externalUrl) {
          cleanupUploadedFiles(files);
          res.status(400).json({ error: 'يرجى اختيار ملف فيديو أو إدخال رابط فيديو مباشر.' });
          return;
        }

        if (!videoFile && externalUrl && !isSafeExternalMediaUrl(externalUrl)) {
          cleanupUploadedFiles(files);
          res.status(400).json({ error: 'رابط الفيديو غير صالح. استخدم رابط https مباشر وموثوق.' });
          return;
        }

        const safeGenre = ALLOWED_GENRES.includes(genre) ? genre : 'أكشن';
        const safeLanguage = ALLOWED_LANGUAGES.includes(language) ? language : 'مترجم عربي';
        const safeQuality = ALLOWED_QUALITIES.includes(quality) ? quality : '1080p';
        const creatorName =
          creatorNameInput.slice(0, 40) || synced.dbUser.displayName || 'stadio Do Anime';

        const totalVideos = await getVideoCount();
        const thumbnailUrl = thumbFile
          ? `/api/media/${thumbFile.filename}`
          : FALLBACK_THUMBS[totalVideos % FALLBACK_THUMBS.length];

        const created = await createVideo({
          title,
          seriesTitle: seriesTitle.slice(0, 80) || title,
          description: description.slice(0, 1500) || 'تم نشر هذا العمل عبر لوحة مالك stadio Do Anime.',
          genre: safeGenre,
          episodeNumber,
          seasonNumber,
          language: safeLanguage,
          quality: safeQuality,
          durationSec,
          thumbnailUrl,
          videoUrl: videoFile ? `/api/media/${videoFile.filename}` : externalUrl,
          mediaFilename: videoFile ? videoFile.filename : null,
          thumbFilename: thumbFile ? thumbFile.filename : null,
          creatorName,
          ownerUserId: synced.dbUser.id,
        });

        res.status(201).json({ video: created });
      } catch (error) {
        cleanupUploadedFiles(files);
        console.error('POST /api/videos/upload failed:', error);
        res.status(500).json({ error: 'تعذر حفظ الفيديو. يرجى المحاولة مرة أخرى.' });
      }
    }
  );

  // OWNER-ONLY Chunked Video Upload (bypasses 32MB Cloud Run single-request proxy limit)
  app.post('/api/videos/upload/init', requireOwner, (req: AuthRequest, res: Response) => {
    try {
      cleanupExpiredChunkSessions();
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
      const totalSize = Number(req.body?.totalSize);
      const totalChunks = Number(req.body?.totalChunks);

      const ext = VIDEO_MIME_EXT[mimeType];
      if (!ext) {
        res.status(400).json({ error: 'صيغة الفيديو غير مدعومة. الصيغ المسموحة: MP4, WebM, MOV.' });
        return;
      }

      if (!Number.isFinite(totalSize) || totalSize <= 0 || totalSize > MAX_VIDEO_BYTES) {
        res.status(400).json({ error: 'الحد الأقصى لحجم الفيديو هو 1 جيجابايت.' });
        return;
      }

      if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 300) {
        res.status(400).json({ error: 'بيانات تقسيم الملف غير صالحة.' });
        return;
      }

      const uploadId = crypto.randomUUID();
      const chunkDir = getConfinedChunkDir(uploadId);
      if (!chunkDir) {
        res.status(500).json({ error: 'تعذر بدء جلسة الرفع.' });
        return;
      }

      fs.mkdirSync(chunkDir, { recursive: true });
      const meta: ChunkUploadMeta = {
        uploadId,
        ownerUid: req.user!.uid,
        ext,
        totalSize,
        totalChunks,
        createdAt: Date.now(),
      };
      fs.writeFileSync(path.resolve(chunkDir, 'meta.json'), JSON.stringify(meta), 'utf8');
      res.status(201).json({ uploadId });
    } catch (error) {
      console.error('POST /api/videos/upload/init failed:', error);
      res.status(500).json({ error: 'تعذر تهيئة رفع الفيديو.' });
    }
  });

  app.post(
    '/api/videos/upload/chunk',
    requireOwner,
    (req: Request, res: Response, next: NextFunction) => {
      chunkMemoryMiddleware.single('chunk')(req, res, (err: unknown) => {
        if (err) {
          res.status(400).json({ error: 'حجم جزء الفيديو يتجاوز الحد المسموح.' });
          return;
        }
        next();
      });
    },
    (req: AuthRequest, res: Response) => {
      try {
        const uploadId = typeof req.body?.uploadId === 'string' ? req.body.uploadId.trim() : '';
        const chunkIndex = Number(req.body?.chunkIndex);
        const chunkFile = req.file;

        if (!chunkFile || !chunkFile.buffer) {
          res.status(400).json({ error: 'لم يتم استلام بيانات جزء الفيديو.' });
          return;
        }

        const chunkDir = getConfinedChunkDir(uploadId);
        if (!chunkDir || !fs.existsSync(chunkDir)) {
          res.status(404).json({ error: 'جلسة الرفع غير موجودة أو انتهت صلاحيتها.' });
          return;
        }

        const metaPath = path.resolve(chunkDir, 'meta.json');
        if (!fs.existsSync(metaPath)) {
          res.status(404).json({ error: 'بيانات جلسة الرفع مفقودة.' });
          return;
        }

        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as ChunkUploadMeta;
        if (meta.ownerUid !== req.user?.uid) {
          res.status(403).json({ error: 'غير مصرح لك بالكتابة في جلسة الرفع هذه.' });
          return;
        }

        if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= meta.totalChunks) {
          res.status(400).json({ error: 'رقم الجزء غير صالح.' });
          return;
        }

        const chunkPath = path.resolve(chunkDir, `chunk_${String(chunkIndex).padStart(6, '0')}`);
        if (!chunkPath.startsWith(chunkDir + path.sep)) {
          res.status(400).json({ error: 'مسار الجزء غير صالح.' });
          return;
        }

        fs.writeFileSync(chunkPath, chunkFile.buffer);
        res.json({ ok: true, chunkIndex });
      } catch (error) {
        console.error('POST /api/videos/upload/chunk failed:', error);
        res.status(500).json({ error: 'فشل حفظ جزء الفيديو.' });
      }
    }
  );

  app.post(
    '/api/videos/upload/complete',
    requireOwner,
    (req: Request, res: Response, next: NextFunction) => {
      uploadMiddleware.fields([{ name: 'thumbnail', maxCount: 1 }])(req, res, (err: unknown) => {
        if (err) {
          res.status(400).json({
            error: err instanceof Error ? err.message : 'تعذر معالجة صورة الغلاف.',
          });
          return;
        }
        next();
      });
    },
    async (req: AuthRequest, res: Response) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const thumbFile = files?.thumbnail?.[0];
      const uploadId = typeof req.body?.uploadId === 'string' ? req.body.uploadId.trim() : '';
      const chunkDir = getConfinedChunkDir(uploadId);
      let assembledFilename: string | null = null;

      try {
        const synced = await syncDecodedUser(req);
        if (!synced || !synced.isOwner) {
          cleanupUploadedFiles(files);
          res.status(403).json({ error: 'رفع الفيديوهات متاح لمالك المنصة فقط.' });
          return;
        }

        if (!chunkDir || !fs.existsSync(chunkDir)) {
          cleanupUploadedFiles(files);
          res.status(404).json({ error: 'جلسة الرفع غير موجودة.' });
          return;
        }

        const metaPath = path.resolve(chunkDir, 'meta.json');
        if (!fs.existsSync(metaPath)) {
          cleanupUploadedFiles(files);
          res.status(404).json({ error: 'بيانات جلسة الرفع غير موجودة.' });
          return;
        }

        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as ChunkUploadMeta;
        if (meta.ownerUid !== req.user?.uid) {
          cleanupUploadedFiles(files);
          res.status(403).json({ error: 'غير مصرح لك بإتمام جلسة الرفع هذه.' });
          return;
        }

        const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const seriesTitle = typeof req.body?.seriesTitle === 'string' ? req.body.seriesTitle.trim() : '';
        const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
        const genre = typeof req.body?.genre === 'string' ? req.body.genre.trim() : 'أكشن';
        const language = typeof req.body?.language === 'string' ? req.body.language.trim() : 'مترجم عربي';
        const quality = typeof req.body?.quality === 'string' ? req.body.quality.trim() : '1080p';
        const episodeNumber = Math.max(1, Math.min(9999, Number(req.body?.episodeNumber) || 1));
        const seasonNumber = Math.max(1, Math.min(99, Number(req.body?.seasonNumber) || 1));
        const durationSec = Math.max(1, Math.min(36000, Math.round(Number(req.body?.durationSec) || 120)));
        const creatorNameInput = typeof req.body?.creatorName === 'string' ? req.body.creatorName.trim() : '';

        if (title.length < 2 || title.length > 120) {
          cleanupUploadedFiles(files);
          res.status(400).json({ error: 'عنوان الفيديو يجب أن يكون بين حرفين و120 حرفاً.' });
          return;
        }

        const finalFilename = `${crypto.randomUUID()}${meta.ext}`;
        const targetPath = path.resolve(UPLOADS_DIR, finalFilename);
        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          cleanupUploadedFiles(files);
          res.status(500).json({ error: 'مسار الحفظ غير صالح.' });
          return;
        }

        await assembleChunksToFile(chunkDir, meta.totalChunks, targetPath);
        assembledFilename = finalFilename;

        try {
          fs.rmSync(chunkDir, { recursive: true, force: true });
        } catch {
          // ignore cleanup
        }

        const safeGenre = ALLOWED_GENRES.includes(genre) ? genre : 'أكشن';
        const safeLanguage = ALLOWED_LANGUAGES.includes(language) ? language : 'مترجم عربي';
        const safeQuality = ALLOWED_QUALITIES.includes(quality) ? quality : '1080p';
        const creatorName =
          creatorNameInput.slice(0, 40) || synced.dbUser.displayName || 'stadio Do Anime';

        const totalVideos = await getVideoCount();
        const thumbnailUrl = thumbFile
          ? `/api/media/${thumbFile.filename}`
          : FALLBACK_THUMBS[totalVideos % FALLBACK_THUMBS.length];

        const created = await createVideo({
          title,
          seriesTitle: seriesTitle.slice(0, 80) || title,
          description: description.slice(0, 1500) || 'تم نشر هذا العمل عبر لوحة مالك stadio Do Anime.',
          genre: safeGenre,
          episodeNumber,
          seasonNumber,
          language: safeLanguage,
          quality: safeQuality,
          durationSec,
          thumbnailUrl,
          videoUrl: `/api/media/${finalFilename}`,
          mediaFilename: finalFilename,
          thumbFilename: thumbFile ? thumbFile.filename : null,
          creatorName,
          ownerUserId: synced.dbUser.id,
        });

        res.status(201).json({ video: created });
      } catch (error) {
        cleanupUploadedFiles(files);
        if (assembledFilename) {
          const resolved = path.resolve(UPLOADS_DIR, assembledFilename);
          if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
            try {
              fs.unlinkSync(resolved);
            } catch {
              // ignore
            }
          }
        }
        if (chunkDir && fs.existsSync(chunkDir)) {
          try {
            fs.rmSync(chunkDir, { recursive: true, force: true });
          } catch {
            // ignore
          }
        }
        console.error('POST /api/videos/upload/complete failed:', error);
        const msg =
          error instanceof Error && error.message ? error.message : 'تعذر إتمام حفظ الفيديو.';
        res.status(500).json({ error: msg });
      }
    }
  );

  // Secure HTTP Range media streaming (public for viewers)
  app.get('/api/media/:filename', (req: Request, res: Response) => {
    const filename = req.params.filename;
    if (!/^[a-f0-9-]+\.(mp4|webm|mov|m4v|jpg|jpeg|png|webp)$/i.test(filename)) {
      res.status(400).json({ error: 'اسم الملف غير صالح.' });
      return;
    }

    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType = EXT_CONTENT_TYPE[ext] || 'application/octet-stream';
    const stat = fs.statSync(resolved);
    const fileSize = stat.size;

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const range = req.headers.range;
    if (range && contentType.startsWith('video/')) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : Math.min(start + 2 * 1024 * 1024 - 1, fileSize - 1);

      if (Number.isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
      });
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(resolved).pipe(res);
  });

  // View counter (PostgreSQL)
  app.post('/api/videos/:id/view', async (req: Request, res: Response) => {
    try {
      const views = await incrementViews(req.params.id);
      if (views === null) {
        res.status(404).json({ error: 'الفيديو غير موجود.' });
        return;
      }
      res.json({ views });
    } catch (error) {
      console.error('POST /api/videos/:id/view failed:', error);
      res.status(500).json({ error: 'تعذر تحديث عدد المشاهدات.' });
    }
  });

  // Toggle like (PostgreSQL)
  app.post('/api/videos/:id/like', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const likerKey = getLikerKey(req);
      const result = await toggleLike(req.params.id, likerKey);
      if (!result) {
        res.status(404).json({ error: 'الفيديو غير موجود.' });
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('POST /api/videos/:id/like failed:', error);
      res.status(500).json({ error: 'تعذر تحديث الإعجاب.' });
    }
  });

  // Add comment (visitors & signed-in users/owner)
  app.post('/api/videos/:id/comments', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const authorInput = typeof req.body?.authorName === 'string' ? req.body.authorName.trim() : '';
      const timecodeSec =
        typeof req.body?.timecodeSec === 'number' &&
        Number.isFinite(req.body.timecodeSec) &&
        req.body.timecodeSec >= 0
          ? Math.floor(req.body.timecodeSec)
          : null;

      if (text.length < 1 || text.length > 600) {
        res.status(400).json({ error: 'التعليق يجب أن يكون بين حرف واحد و600 حرف.' });
        return;
      }

      const synced = await syncDecodedUser(req);
      let authorName = authorInput.slice(0, 35) || 'مشاهد Do Anime';
      let userId: number | null = null;

      if (synced) {
        userId = synced.dbUser.id;
        authorName = synced.isOwner
          ? `${synced.dbUser.displayName} (المالك)`
          : synced.dbUser.displayName;
      }

      const comment = await addComment({
        videoId: req.params.id,
        userId,
        authorName,
        text,
        timecodeSec,
      });

      if (!comment) {
        res.status(404).json({ error: 'الفيديو غير موجود.' });
        return;
      }

      res.status(201).json({ comment });
    } catch (error) {
      console.error('POST /api/videos/:id/comments failed:', error);
      res.status(500).json({ error: 'تعذر إضافة التعليق.' });
    }
  });

  // Watchlist routes for signed-in users (PostgreSQL)
  app.get('/api/watchlist', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const synced = await syncDecodedUser(req);
      if (!synced) {
        res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
        return;
      }
      const watchlistIds = await getUserWatchlistVideoIds(synced.dbUser.id);
      res.json({ watchlistIds });
    } catch (error) {
      console.error('GET /api/watchlist failed:', error);
      res.status(500).json({ error: 'تعذر تحميل قائمة المشاهدة.' });
    }
  });

  app.post('/api/watchlist/:videoId', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const synced = await syncDecodedUser(req);
      if (!synced) {
        res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
        return;
      }
      const result = await toggleUserWatchlist(synced.dbUser.id, req.params.videoId);
      if (!result) {
        res.status(404).json({ error: 'الفيديو غير موجود.' });
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('POST /api/watchlist/:videoId failed:', error);
      res.status(500).json({ error: 'تعذر تحديث قائمة المشاهدة.' });
    }
  });

  // OWNER-ONLY Delete Video (PostgreSQL + Safe Disk Cleanup)
  app.delete('/api/videos/:id', requireOwner, async (req: AuthRequest, res: Response) => {
    try {
      const deleted = await deleteVideo(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'الفيديو غير موجود.' });
        return;
      }

      for (const file of [deleted.mediaFilename, deleted.thumbFilename]) {
        if (file && /^[a-f0-9-]+\.(mp4|webm|mov|m4v|jpg|jpeg|png|webp)$/i.test(file)) {
          const resolved = path.resolve(UPLOADS_DIR, file);
          if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
            try {
              fs.unlinkSync(resolved);
            } catch {
              // ignore disk unlink error
            }
          }
        }
      }

      res.json({ ok: true });
    } catch (error) {
      console.error('DELETE /api/videos/:id failed:', error);
      res.status(500).json({ error: 'تعذر حذف الفيديو.' });
    }
  });

  // Mount Vite middleware in development or static dist in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Do Anime server running on http://0.0.0.0:${PORT}`);
  });
  server.requestTimeout = 30 * 60 * 1000;
  server.headersTimeout = 31 * 60 * 1000;
}

startServer().catch((err) => {
  console.error('Failed to start Do Anime server:', err);
  process.exit(1);
});
