import { envConfig } from '@/config/env.config.js';
import { db } from '@/database/index.js';
import { getAudioMeta, readFileAsync } from '@/helpers/index.js';
import { audioAssetsTable, type AudioAssetsType } from '@/modelSchema/audioAssets.js';
import { musicsTable, type MusicInsertType } from '@/modelSchema/musics.js';
import { initBgRenditionJob } from '@/queue/bgRendition.queue.js';
import { APIError, BadRequestError, NotFoundError } from '@/utils/error.js';
import { asyncHandler } from '@/utils/requestHandler.js';
import { and, desc, eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import path from 'node:path';

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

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

export const getAllMusics = asyncHandler(async (_req: Request, res: Response) => {
  const musics = await db
    .select({ id: musicsTable.id, title: musicsTable.title, duration: musicsTable.duration })
    .from(musicsTable)
    .where(eq(musicsTable.status, 'published'))
    .orderBy(desc(musicsTable.publishedAt));

  return res.handleRequest({
    data: { musics },
    message: 'Musics fetched successfully',
  });
});

export const playAudio = asyncHandler(async (req: Request, res: Response) => {
  const audioId = Number(req.params.audioId);

  if (!Number.isSafeInteger(audioId) || audioId <= 0) {
    throw new BadRequestError('Invalid audio ID.');
  }

  const audioAssets = await db
    .select()
    .from(audioAssetsTable)
    .where(
      and(
        eq(audioAssetsTable.musicId, audioId),
        eq(audioAssetsTable.status, 'published'),
        eq(audioAssetsTable.format, 'HLS'),
      ),
    );

  if (audioAssets.length === 0) {
    throw new BadRequestError('No published audio available.');
  }

  const availableQualities = audioAssets
    .map((asset) => Number(asset.quality))
    .sort((a, b) => a - b);

  return res.handleRequest({
    data: {
      audioId,
      availableQualities,
      playUrl: `/api/v1/music/${audioId}/hls/master`,
    },
    message: 'Audio playback information fetched successfully.',
  });
});

export const getMasterPlaylist = asyncHandler(async (req: Request, res: Response) => {
  const audioId = Number(req.params.audioId);

  if (!Number.isSafeInteger(audioId) || audioId <= 0) {
    throw new BadRequestError('Invalid audio ID.');
  }

  const [asset] = await db
    .select({
      locationKey: audioAssetsTable.locationKey,
    })
    .from(audioAssetsTable)
    .where(
      and(
        eq(audioAssetsTable.musicId, audioId),
        eq(audioAssetsTable.status, 'published'),
        eq(audioAssetsTable.format, 'HLS'),
      ),
    )
    .limit(1);

  if (!asset) {
    throw new NotFoundError('Published audio not found.');
  }

  const songDirectory = path.dirname(asset.locationKey);

  const masterPath = path.resolve(
    envConfig.ROOTS,
    envConfig.PROCESSED_KEY,
    songDirectory,
    'master.m3u8',
  );

  const playlist = await readFileAsync(masterPath);

  res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
  res.setHeader('Cache-Control', 'private, max-age=60');

  return res.send(playlist);
});

export const getRenditionPlaylist = asyncHandler(async (req: Request, res: Response) => {
  const audioId = Number(req.params.audioId);
  const quality = String(req.params.quality) as AudioAssetsType['quality'];

  if (!Number.isSafeInteger(audioId) || audioId <= 0) {
    throw new BadRequestError('Invalid audio ID.');
  }

  const [asset] = await db
    .select({
      locationKey: audioAssetsTable.locationKey,
    })
    .from(audioAssetsTable)
    .where(
      and(
        eq(audioAssetsTable.musicId, audioId),
        eq(audioAssetsTable.status, 'published'),
        eq(audioAssetsTable.quality, `${quality}`),
        eq(audioAssetsTable.format, 'HLS'),
      ),
    )
    .limit(1);

  if (!asset) {
    throw new NotFoundError('Published audio not found.');
  }

  const songDirectory = asset.locationKey;

  const renditionPlaylistPath = path.resolve(
    envConfig.ROOTS,
    envConfig.PROCESSED_KEY,
    songDirectory,
    'playlist.m3u8',
  );
  console.log(renditionPlaylistPath, '<<--------');

  const playlist = await readFileAsync(renditionPlaylistPath);

  // Rewrite segment references to use your API endpoint.
  const rewrittenPlaylist = playlist.replace(
    /^([^#\r\n].*\.ts)$/gm,
    (segment) => `/api/v1/music/${audioId}/hls/${quality}/${path.basename(segment)}`,
  );

  res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
  res.setHeader('Cache-Control', 'private, max-age=60');

  return res.send(rewrittenPlaylist);
});

export const streamAudioSegment = asyncHandler(async (req: Request, res: Response) => {
  const audioId = Number(req.params.audioId);
  const quality = req.params.quality;
  const fileName = String(req.params.fileName);

  const [asset] = await db
    .select({
      locationKey: audioAssetsTable.locationKey,
    })
    .from(audioAssetsTable)
    .where(
      and(
        eq(audioAssetsTable.musicId, audioId),
        eq(audioAssetsTable.quality, quality as AudioAssetsType['quality']),
        eq(audioAssetsTable.status, 'published'),
        eq(audioAssetsTable.format, 'HLS'),
      ),
    )
    .limit(1);

  if (!asset) {
    throw new NotFoundError('Audio asset not found.');
  }

  if (!/^[a-zA-Z0-9_-]+\.ts$/.test(fileName)) {
    throw new BadRequestError('Invalid segment filename.');
  }

  const segmentPath = path.resolve(
    envConfig.ROOTS,
    envConfig.PROCESSED_KEY,
    asset.locationKey,
    fileName,
  );

  const fileStats = await stat(segmentPath);

  if (!fileStats.isFile() || fileStats.size === 0) {
    throw new NotFoundError('Audio segment not found.');
  }

  res.setHeader('Content-Type', 'video/mp2t');
  res.setHeader('Content-Length', fileStats.size);
  res.setHeader('Cache-Control', 'private, max-age=86400');

  await pipeline(createReadStream(segmentPath), res);
});
