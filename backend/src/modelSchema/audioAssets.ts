import { bigint, bigserial, pgEnum, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { musicsTable } from './musics.js';

export const audioAssetStatusEnum = pgEnum('audio_asset_status', [
  'draft',
  'processing',
  'completed',
  'published',
  'archived',
  'deleted',
]);
export const audioAssetFormatEnum = pgEnum('audio_asset_format', ['HLS', 'MP3']);
export const audioAssetQualityEnum = pgEnum('audio_asset_quality', [
  '64',
  '128',
  '192',
  '256',
  '320',
]);
export const audioAssetCodecEnum = pgEnum('audio_asset_codec', ['aac', 'mp3']);

export const audioAssetsTable = pgTable('audio_assets', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  musicId: bigint('music_id', { mode: 'number' }).references(() => musicsTable.id, {
    onDelete: 'set null',
    name: 'audio_assets_music_fk',
    onUpdate: 'cascade',
  }),
  locationKey: text('location_key').notNull(),
  format: audioAssetFormatEnum('format').notNull().default('MP3'),
  status: audioAssetStatusEnum('status').notNull().default('draft'),
  quality: audioAssetQualityEnum('quality').notNull().default('128'),
  codec: audioAssetCodecEnum('codec').notNull().default('mp3'),
  deletedAt: timestamp('deleted_at'),
  archivedAt: timestamp('archived_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type AudioAssetsType = typeof audioAssetsTable.$inferSelect;
export type AudioAssetsInsertType = typeof audioAssetsTable.$inferInsert;
