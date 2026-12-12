export interface VideoComment {
  id: string;
  authorName: string;
  authorId: string | null;
  text: string;
  timecodeSec: number | null;
  createdAt: string;
}

export interface ShowcaseSubtitle {
  start: number;
  end: number;
  text: string;
}

export interface AnimeVideo {
  id: string;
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
  videoUrl: string | null;
  mediaFilename: string | null;
  thumbFilename: string | null;
  isShowcase: boolean;
  showcaseSubtitles?: ShowcaseSubtitle[];
  creatorName: string;
  creatorHandle: string;
  creatorId: string | null;
  views: number;
  likes: number;
  isLiked: boolean;
  commentCount: number;
  comments: VideoComment[];
  createdAt: string;
}

export interface CreatorUser {
  id: string;
  username: string;
  displayName: string;
  bio: string;
}

export type NavSection = 'home' | 'explore' | 'watchlist' | 'studio';
export type SortOption = 'latest' | 'popular' | 'likes';

export const ANIME_GENRES = [
  'الكل',
  'أكشن',
  'خيال',
  'ميكا',
  'مغامرة',
  'غموض',
  'شريحة من الحياة',
  'رياضة وسباقات',
  'دراما',
] as const;

export const UPLOAD_GENRES = ANIME_GENRES.filter((g) => g !== 'الكل');
export const LANGUAGES = ['مترجم عربي', 'مدبلج عربي', 'ياباني أصلي'] as const;
export const QUALITIES = ['4K', '1080p', '720p'] as const;

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatViews(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1)} مليون مشاهدة`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1)} ألف مشاهدة`;
  }
  return `${count} مشاهدة`;
}

export function formatRelativeDate(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `منذ ${mins} دقيقة`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `منذ ${days} يوم`;
  const months = Math.floor(days / 30);
  return `منذ ${months} شهر`;
}
