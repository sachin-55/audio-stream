import { bigserial, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const albumsTable = pgTable('albums', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  name: text('name').notNull(),
  coverImage: text('cover_image'),
  description: text('description').notNull(),
  meta: jsonb('meta'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type AlbumType = typeof albumsTable.$inferSelect;
export type AlbumInsertType = typeof albumsTable.$inferInsert;
