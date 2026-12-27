import { db } from '@/database/index.js';
import { getAudioMeta } from '@/helpers/index.js';
import { musicsTable, type MusicInsertType } from '@/modelSchema/musics.js';
import { initBgRenditionJob } from '@/queue/bgRendition.queue.js';
import { APIError, BadRequestError } from '@/utils/error.js';
import { asyncHandler } from '@/utils/requestHandler.js';
import type { Request, Response } from 'express';

export const musicHealth = asyncHandler(async (_req: Request, res: Response) => {
  return res.handleRequest({ message: 'Music server is healthy' });
});

export const uploadAudio = asyncHandler(async (req: Request, res: Response) => {
  const audio = req.file;
  const { title, albumId, artistId } = req.body;
  const key = audio?.filename;

  if (!key) {
    throw new BadRequestError('Key not found on uploaded audio');
  }

  const meta = await getAudioMeta(audio?.path);

  const values: MusicInsertType = {
    title,
    albumId,
    artistId,
    status: 'draft',
    originalKey: key,
    duration: meta.format.duration,
    size: meta.format.size,
    meta,
  };

  const [uploadResult] = await db.insert(musicsTable).values(values).returning();

  if (!uploadResult) {
    throw new APIError('Failed', 'Failed to upload audio into database');
  }

  await initBgRenditionJob({ audioId: uploadResult.id, key: uploadResult.originalKey });

  return res.handleRequest({
    message: 'Audio uploaded successfully',
    data: { music: uploadResult },
  });
});
