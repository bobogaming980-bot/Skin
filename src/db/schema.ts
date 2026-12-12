import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  photoUrl: text('photo_url'),
  role: text('role').notNull().default('viewer'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const videos = pgTable('videos', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  seriesTitle: text('series_title').notNull(),
  description: text('description').notNull(),
  genre: text('genre').notNull(),
  episodeNumber: integer('episode_number').notNull().default(1),
  seasonNumber: integer('season_number').notNull().default(1),
  language: text('language').notNull().default('مترجم عربي'),
  quality: text('quality').notNull().default('1080p'),
  durationSec: integer('duration_sec').notNull().default(120),
  thumbnailUrl: text('thumbnail_url').notNull(),
  videoUrl: text('video_url'),
  mediaFilename: text('media_filename'),
  thumbFilename: text('thumb_filename'),
  isShowcase: boolean('is_showcase').notNull().default(false),
  showcaseSubtitlesJson: text('showcase_subtitles_json'),
  creatorName: text('creator_name').notNull(),
  creatorHandle: text('creator_handle').notNull(),
  ownerUserId: integer('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
  views: integer('views').notNull().default(0),
  likesCount: integer('likes_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const videoLikes = pgTable(
  'video_likes',
  {
    id: serial('id').primaryKey(),
    videoId: text('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    likerKey: text('liker_key').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('video_likes_video_liker_idx').on(table.videoId, table.likerKey)]
);

export const comments = pgTable('comments', {
  id: text('id').primaryKey(),
  videoId: text('video_id')
    .notNull()
    .references(() => videos.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  authorName: text('author_name').notNull(),
  text: text('text').notNull(),
  timecodeSec: integer('timecode_sec'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const watchlistItems = pgTable(
  'watchlist_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    videoId: text('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('watchlist_user_video_idx').on(table.userId, table.videoId)]
);

export const usersRelations = relations(users, ({ many }) => ({
  videos: many(videos),
  comments: many(comments),
  watchlistItems: many(watchlistItems),
}));

export const videosRelations = relations(videos, ({ one, many }) => ({
  owner: one(users, {
    fields: [videos.ownerUserId],
    references: [users.id],
  }),
  comments: many(comments),
  likes: many(videoLikes),
  watchlistEntries: many(watchlistItems),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  video: one(videos, {
    fields: [comments.videoId],
    references: [videos.id],
  }),
  author: one(users, {
    fields: [comments.userId],
    references: [users.id],
  }),
}));

export const videoLikesRelations = relations(videoLikes, ({ one }) => ({
  video: one(videos, {
    fields: [videoLikes.videoId],
    references: [videos.id],
  }),
}));

export const watchlistItemsRelations = relations(watchlistItems, ({ one }) => ({
  user: one(users, {
    fields: [watchlistItems.userId],
    references: [users.id],
  }),
  video: one(videos, {
    fields: [watchlistItems.videoId],
    references: [videos.id],
  }),
}));
