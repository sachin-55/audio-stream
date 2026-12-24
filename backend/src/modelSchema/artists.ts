import { bigserial, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const artistsTable = pgTable('artists', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  name: text('name').notNull(),
  avatar: text('avatar'),
  bio: text('bio'),
  meta: jsonb('meta'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type ArtistType = typeof artistsTable.$inferSelect;
export type ArtistInsertType = typeof artistsTable.$inferInsert;
