import { bigint, bigserial, boolean, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { usersTable } from './users.js';

export const profilesTable = pgTable('profiles', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  userId: bigint('user_id', { mode: 'number' })
    .references(() => usersTable.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  avatar: text('avatar').default(''),
  isDefault: boolean('is_default').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type ProfileType = typeof profilesTable.$inferSelect;
