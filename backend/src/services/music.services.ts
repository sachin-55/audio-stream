import { db } from '@/database/index.js';
import { musicsTable, type MusicStatusType } from '@/modelSchema/musics.js';
import { eq } from 'drizzle-orm';

export const updateMusicStatus = async (audioId: number, status: MusicStatusType) => {
  const [music] = await db
    .update(musicsTable)
    .set({
      status,
      publishedAt: status === 'published' ? new Date() : musicsTable.publishedAt,
    })
    .where(eq(musicsTable.id, audioId))
    .returning();
  return music;
};
