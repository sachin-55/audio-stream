import { db } from '@/database/index.js';
import { metersTable } from '@/modelSchema/meters.js';
import { and, eq } from 'drizzle-orm';

export const upsertMainMeter = async (profileId: number) => {
  const [meter] = await db
    .insert(metersTable)
    .values({ name: 'Main Meter', profileId, isMain: true, ownerPays: true })
    .returning();

  return meter;
};

export const getMainMeter = async (profileId: number) => {
  const [mainMeter] = await db
    .select()
    .from(metersTable)
    .where(and(eq(metersTable.profileId, profileId), eq(metersTable.isMain, true)));

  if (mainMeter) return mainMeter;

  return upsertMainMeter(profileId);
};
