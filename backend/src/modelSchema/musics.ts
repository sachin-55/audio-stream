import { bigint, bigserial, pgEnum, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { albumsTable } from './albums.js';
import { artistsTable } from './artists.js';

export const musicStatusEnum = pgEnum('music_status', [
  'draft',
  'processing',
  'completed',
  'published',
  'archived',
  'deleted',
]);

export const musicsTable = pgTable('musics', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  title: text('title').notNull(),
  duration: text('duration'),
  originalKey: text('original_key'),
  artistId: bigint('artist_id', { mode: 'number' }).references(() => artistsTable.id, {
    onDelete: 'set null',
    name: 'musics_artist_fk',
    onUpdate: 'cascade',
  }),
  albumId: bigint('album_id', { mode: 'number' }).references(() => albumsTable.id, {
    onDelete: 'set null',
    name: 'musics_album_fk',
    onUpdate: 'cascade',
  }),
  status: musicStatusEnum('status').notNull().default('draft'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  deletedAt: timestamp('deleted_at'),
  archivedAt: timestamp('archived_at'),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type MusicType = typeof musicsTable.$inferSelect;
export type MusicInsertType = typeof musicsTable.$inferInsert;
