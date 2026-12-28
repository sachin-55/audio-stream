import { db } from '@/database/index.js';
import { audioAssetsTable, type AudioAssetsInsertType } from '@/modelSchema/audioAssets.js';
import { and, eq } from 'drizzle-orm';

type UpsertAudioAssetInput = {
  quality: AudioAssetsInsertType['quality'];
  locationKey: string;
  status?: AudioAssetsInsertType['status'];
  format?: AudioAssetsInsertType['format'];
  codec?: AudioAssetsInsertType['codec'];
};

export const upsertAudioAssets = async (audioId: number, data: UpsertAudioAssetInput) => {
  const { quality, locationKey, status, format, codec } = data;

  const [asset] = await db
    .insert(audioAssetsTable)
    .values({
      musicId: audioId,
      quality,
      locationKey,
      ...(status !== undefined && { status }),
      ...(format !== undefined && { format }),
      ...(codec !== undefined && { codec }),
    })
    .onConflictDoUpdate({
      target: [audioAssetsTable.musicId, audioAssetsTable.quality],
      set: {
        ...(locationKey !== undefined && { locationKey }),
        ...(status !== undefined && { status }),
        ...(format !== undefined && { format }),
        ...(codec !== undefined && { codec }),
      },
    })
    .returning();

  return asset;
};
export const updateAudioAssetsStatus = async (
  audioId: number,
  status: AudioAssetsInsertType['status'],
  quality: NonNullable<AudioAssetsInsertType['quality']>,
) => {
  const [asset] = await db
    .update(audioAssetsTable)
    .set({
      status,
      updatedAt: new Date(),
    })
    .where(and(eq(audioAssetsTable.musicId, audioId), eq(audioAssetsTable.quality, quality)))
    .returning();

  if (!asset) {
    throw new Error(`Audio asset not found for musicId=${audioId}, quality=${quality}`);
  }

  return asset;
};
