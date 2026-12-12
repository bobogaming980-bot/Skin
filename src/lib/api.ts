import type { AnimeVideo, SortOption, VideoComment } from '../types';
import { getFreshIdToken } from './firebase';

const CLIENT_ID_KEY = 'do_anime_client_id';
const WATCHLIST_KEY = 'do_anime_watchlist';
const HISTORY_KEY = 'do_anime_history';

export interface AuthUserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  role: 'owner' | 'viewer';
  isOwner: boolean;
}

export function getClientId(): string {
  try {
    let existing = localStorage.getItem(CLIENT_ID_KEY);
    if (!existing) {
      existing = `c_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
      localStorage.setItem(CLIENT_ID_KEY, existing);
    }
    return existing;
  } catch {
    return 'c_ephemeral';
  }
}

export function getStoredWatchlist(): string[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveStoredWatchlist(ids: string[]): void {
  try {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage quota
  }
}

export function getStoredHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function pushWatchHistory(videoId: string): string[] {
  const current = getStoredHistory().filter((id) => id !== videoId);
  const next = [videoId, ...current].slice(0, 30);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

async function buildHeaders(
  extra?: Record<string, string>,
  forceRefreshToken = false
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-Client-Id': getClientId(),
    ...extra,
  };
  const token = await getFreshIdToken(forceRefreshToken);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchWithAuthRetry(
  url: string,
  init: Omit<RequestInit, 'headers'> & { headers?: Record<string, string> } = {}
): Promise<Response> {
  const headers = await buildHeaders(init.headers, false);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 && headers.Authorization) {
    const refreshedHeaders = await buildHeaders(init.headers, true);
    if (refreshedHeaders.Authorization) {
      return fetch(url, { ...init, headers: refreshedHeaders });
    }
  }
  return res;
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = typeof data?.error === 'string' ? data.error : 'حدث خطأ غير متوقع في الخادم.';
    throw new Error(msg);
  }
  return data as T;
}

export async function fetchCurrentUserProfile(): Promise<{
  user: AuthUserProfile;
  watchlistIds: string[];
}> {
  const res = await fetchWithAuthRetry('/api/auth/me');
  return parseJson<{ user: AuthUserProfile; watchlistIds: string[] }>(res);
}

export async function fetchVideos(params?: {
  q?: string;
  genre?: string;
  sort?: SortOption;
}): Promise<AnimeVideo[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.genre && params.genre !== 'الكل') qs.set('genre', params.genre);
  if (params?.sort) qs.set('sort', params.sort);

  const url = qs.toString() ? `/api/videos?${qs.toString()}` : '/api/videos';
  const res = await fetchWithAuthRetry(url);
  const data = await parseJson<{ videos: AnimeVideo[] }>(res);
  return data.videos;
}

export async function incrementVideoView(id: string): Promise<{ views: number }> {
  const res = await fetchWithAuthRetry(`/api/videos/${encodeURIComponent(id)}/view`, {
    method: 'POST',
  });
  return parseJson<{ views: number }>(res);
}

export async function toggleVideoLike(id: string): Promise<{ likes: number; isLiked: boolean }> {
  const res = await fetchWithAuthRetry(`/api/videos/${encodeURIComponent(id)}/like`, {
    method: 'POST',
  });
  return parseJson<{ likes: number; isLiked: boolean }>(res);
}

export async function postVideoComment(
  id: string,
  payload: { text: string; authorName?: string; timecodeSec?: number | null }
): Promise<VideoComment> {
  const res = await fetchWithAuthRetry(`/api/videos/${encodeURIComponent(id)}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ comment: VideoComment }>(res);
  return data.comment;
}

export async function toggleServerWatchlist(
  videoId: string
): Promise<{ saved: boolean; watchlistIds: string[] }> {
  const res = await fetchWithAuthRetry(`/api/watchlist/${encodeURIComponent(videoId)}`, {
    method: 'POST',
  });
  return parseJson<{ saved: boolean; watchlistIds: string[] }>(res);
}

export async function deleteUploadedVideo(id: string): Promise<void> {
  const res = await fetchWithAuthRetry(`/api/videos/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJson<{ ok: boolean }>(res);
}

export interface UploadVideoPayload {
  videoFile: File | null;
  thumbnailFile: File | Blob | null;
  externalUrl: string;
  title: string;
  seriesTitle: string;
  description: string;
  genre: string;
  episodeNumber: number;
  seasonNumber: number;
  language: string;
  quality: string;
  durationSec: number;
  creatorName: string;
}

const UPLOAD_CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB per request (safe under Cloud Run 32MB limit)

function sendSingleFormRequest<T>(
  url: string,
  formData: FormData,
  token: string,
  onProgress?: (loaded: number, total: number) => void
): Promise<{ status: number; data: T & { error?: string } }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.timeout = 10 * 60 * 1000;
    xhr.setRequestHeader('X-Client-Id', getClientId());
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(event.loaded, event.total);
        }
      };
    }

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as T & { error?: string };
        resolve({ status: xhr.status, data: parsed });
      } catch {
        reject(new Error('تعذر قراءة استجابة الخادم أثناء الرفع.'));
      }
    };

    xhr.ontimeout = () => reject(new Error('انتهت مهلة الاتصال أثناء رفع الفيديو.'));
    xhr.onerror = () => reject(new Error('انقطع الاتصال بالخادم أثناء رفع الفيديو.'));
    xhr.send(formData);
  });
}

async function uploadChunkWithRetry(
  uploadId: string,
  chunkIndex: number,
  chunkBlob: Blob,
  onChunkProgress: (loadedBytes: number) => void
): Promise<void> {
  const maxAttempts = 4;
  let forceRefresh = false;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const token = await getFreshIdToken(forceRefresh);
    if (!token) {
      throw new Error('يرجى تسجيل الدخول بحساب المالك أولاً.');
    }

    const formData = new FormData();
    formData.append('uploadId', uploadId);
    formData.append('chunkIndex', String(chunkIndex));
    formData.append('chunk', chunkBlob, `chunk_${chunkIndex}.bin`);

    try {
      const { status, data } = await sendSingleFormRequest<{ ok?: boolean }>(
        '/api/videos/upload/chunk',
        formData,
        token,
        (loaded) => onChunkProgress(Math.min(loaded, chunkBlob.size))
      );

      if (status >= 200 && status < 300) {
        return;
      }
      if (status === 401 && attempt < maxAttempts) {
        forceRefresh = true;
        continue;
      }
      if (status >= 500 && attempt < maxAttempts) {
        await new Promise((r) => window.setTimeout(r, 1000 * attempt));
        continue;
      }
      const err = new Error(data?.error || 'فشل رفع جزء من الفيديو.');
      (err as Error & { nonRetryable?: boolean }).nonRetryable = true;
      throw err;
    } catch (err) {
      if (
        (err instanceof Error && (err as Error & { nonRetryable?: boolean }).nonRetryable) ||
        attempt === maxAttempts
      ) {
        throw err instanceof Error ? err : new Error('انقطع الاتصال بالخادم أثناء رفع الفيديو.');
      }
      await new Promise((r) => window.setTimeout(r, 1000 * attempt));
    }
  }
}

export async function uploadVideoWithProgress(
  payload: UploadVideoPayload,
  onProgress: (percent: number) => void
): Promise<AnimeVideo> {
  let token = await getFreshIdToken(true);
  if (!token) {
    throw new Error('يرجى تسجيل الدخول بحساب المالك أولاً.');
  }

  // External video URL path (no local file upload needed)
  if (!payload.videoFile) {
    const formData = new FormData();
    if (payload.thumbnailFile) {
      const thumbName =
        payload.thumbnailFile instanceof File ? payload.thumbnailFile.name : 'auto-frame.jpg';
      formData.append('thumbnail', payload.thumbnailFile, thumbName);
    }
    formData.append('externalUrl', payload.externalUrl);
    formData.append('title', payload.title);
    formData.append('seriesTitle', payload.seriesTitle);
    formData.append('description', payload.description);
    formData.append('genre', payload.genre);
    formData.append('episodeNumber', String(payload.episodeNumber));
    formData.append('seasonNumber', String(payload.seasonNumber));
    formData.append('language', payload.language);
    formData.append('quality', payload.quality);
    formData.append('durationSec', String(payload.durationSec));
    formData.append('creatorName', payload.creatorName);

    const { status, data } = await sendSingleFormRequest<{ video?: AnimeVideo }>(
      '/api/videos/upload',
      formData,
      token,
      (loaded, total) => onProgress(Math.min(99, Math.round((loaded / total) * 100)))
    );
    if (status >= 200 && status < 300 && data.video) {
      onProgress(100);
      return data.video;
    }
    throw new Error(data?.error || 'فشل نشر الفيديو.');
  }

  // Chunked file upload path (4MB chunks, works reliably up to 1GB through Cloud Run)
  const file = payload.videoFile;
  const totalChunks = Math.max(1, Math.ceil(file.size / UPLOAD_CHUNK_SIZE));

  const initRes = await fetchWithAuthRetry('/api/videos/upload/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mimeType: file.type,
      totalSize: file.size,
      totalChunks,
    }),
  });
  const { uploadId } = await parseJson<{ uploadId: string }>(initRes);

  let completedBytes = 0;
  for (let i = 0; i < totalChunks; i += 1) {
    const start = i * UPLOAD_CHUNK_SIZE;
    const end = Math.min(file.size, start + UPLOAD_CHUNK_SIZE);
    const chunkBlob = file.slice(start, end);

    await uploadChunkWithRetry(uploadId, i, chunkBlob, (chunkLoaded) => {
      const pct = Math.min(96, Math.round(((completedBytes + chunkLoaded) / file.size) * 96));
      onProgress(pct);
    });

    completedBytes += chunkBlob.size;
    onProgress(Math.min(96, Math.round((completedBytes / file.size) * 96)));
  }

  token = await getFreshIdToken(true);
  if (!token) {
    throw new Error('يرجى تسجيل الدخول بحساب المالك أولاً.');
  }

  const completeForm = new FormData();
  completeForm.append('uploadId', uploadId);
  if (payload.thumbnailFile) {
    const thumbName =
      payload.thumbnailFile instanceof File ? payload.thumbnailFile.name : 'auto-frame.jpg';
    completeForm.append('thumbnail', payload.thumbnailFile, thumbName);
  }
  completeForm.append('title', payload.title);
  completeForm.append('seriesTitle', payload.seriesTitle);
  completeForm.append('description', payload.description);
  completeForm.append('genre', payload.genre);
  completeForm.append('episodeNumber', String(payload.episodeNumber));
  completeForm.append('seasonNumber', String(payload.seasonNumber));
  completeForm.append('language', payload.language);
  completeForm.append('quality', payload.quality);
  completeForm.append('durationSec', String(payload.durationSec));
  completeForm.append('creatorName', payload.creatorName);

  onProgress(98);
  const completeRes = await sendSingleFormRequest<{ video?: AnimeVideo }>(
    '/api/videos/upload/complete',
    completeForm,
    token
  );
  if (completeRes.status >= 200 && completeRes.status < 300 && completeRes.data.video) {
    onProgress(100);
    return completeRes.data.video;
  }
  throw new Error(completeRes.data?.error || 'تعذر إتمام حفظ الفيديو.');
}
