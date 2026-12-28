import { defaultWorkerConfig } from '@/config/queueAndWorker.js';
import { ALLOWED_AUDIO_BITRATES_MAP } from '@/constants/index.js';
import { RENDITION_QUEUE_NAME } from '@/constants/queue.js';
import { RENDITION_FAILURE_COUNT } from '@/constants/redisKeys.js';
import {
  checkAudioQuality,
  checkSegmentAccCodecs,
  createTempDirectoryForBitValues,
  generateMasterPlaylist,
  moveFromTempToProcessed,
  runFFmpegHLS,
} from '@/helpers/audio.helpers.js';
import { redisHelpers } from '@/helpers/redis.helpers.js';
import { initBgRenditionJob } from '@/queue/bgRendition.queue.js';
import {
  initCreatePlaylistJob,
  initMergePlaylistJob,
  initValidateAndMovePlaylistJob,
} from '@/queue/rendition.queue.js';
import { updateAudioAssetsStatus, updateMusicStatus, upsertAudioAssets } from '@/services/index.js';
import type {
  BitRateType,
  RenditionCategorizationJobDataType,
  RenditionPlaylistCreationJobDataType,
} from '@/types/index.js';
import type {
  RenditionMergePlaylistJobDataType,
  RenditionValidateAndMovePlaylistJobDataType,
} from '@/types/queue.js';
import { Job, Worker } from 'bullmq';
import path from 'node:path';

const getAllowedBitrates = (bitRate: number) => {
  const allowed = new Map<number, BitRateType>();
  for (const [key, value] of ALLOWED_AUDIO_BITRATES_MAP.entries()) {
    if (key <= bitRate) {
      allowed.set(key, value);
    }
  }
  return allowed;
};
const getPossibleQualitiesFromMaxQuality = (maxQuality: BitRateType) => {
  const allowed: BitRateType[] = [];
  for (const [_, value] of ALLOWED_AUDIO_BITRATES_MAP.entries()) {
    if (value <= maxQuality) {
      allowed.push(value);
    }
  }
  return allowed.sort((a, b) => a - b);
};

const CATEGORIZED_AUDIO_STREAMS_KEY = 'categorized_audio_streams';
const getCategorizedAudioStreamsKey = (audioId: number) => `audio-${audioId}`;

export const renditionWorker = new Worker<
  | RenditionCategorizationJobDataType
  | RenditionPlaylistCreationJobDataType
  | RenditionMergePlaylistJobDataType
  | RenditionValidateAndMovePlaylistJobDataType
>(
  RENDITION_QUEUE_NAME.name,
  async (
    job: Job<
      | RenditionCategorizationJobDataType
      | RenditionPlaylistCreationJobDataType
      | RenditionMergePlaylistJobDataType
      | RenditionValidateAndMovePlaylistJobDataType
    >,
  ) => {
    try {
      if (job.name === RENDITION_QUEUE_NAME.renditionCategorizeJob) {
        const { audioId, key, meta } = job.data as RenditionCategorizationJobDataType;

        const { bit_rate } = meta.stream;

        const allowedBitrates = getAllowedBitrates(bit_rate);

        const maxAudioQuality = Math.max(...allowedBitrates.values());
        let count = 0;
        for (const [_, bitrateValue] of allowedBitrates.entries()) {
          await createTempDirectoryForBitValues(key, `${bitrateValue}k`);

          await upsertAudioAssets(audioId, {
            quality: `${bitrateValue}`,
            status: 'processing',
            codec: 'aac',
            format: 'HLS',
            locationKey: path.resolve(key, `${bitrateValue}k`),
          });
          await initCreatePlaylistJob(
            {
              audioId,
              audioQuality: bitrateValue,
              key,
              maxAudioQuality: maxAudioQuality as BitRateType,
            },
            1000 * count,
          );
          count++;
        }

        await redisHelpers.incrHashFieldRedis(
          CATEGORIZED_AUDIO_STREAMS_KEY,
          getCategorizedAudioStreamsKey(audioId),
          count,
        );
      }
      if (job.name === RENDITION_QUEUE_NAME.renditionCreatePlaylistJob) {
        const { audioId, audioQuality, key, maxAudioQuality } =
          job.data as RenditionPlaylistCreationJobDataType;
        // 2. Run FFmpeg HLS transcoding

        await runFFmpegHLS(key, audioQuality);

        await redisHelpers.incrHashFieldRedis(
          CATEGORIZED_AUDIO_STREAMS_KEY,
          getCategorizedAudioStreamsKey(audioId),
          -1,
        );
        const cacheValue = await redisHelpers.getHashFieldRedis(
          CATEGORIZED_AUDIO_STREAMS_KEY,
          getCategorizedAudioStreamsKey(audioId),
        );
        console.log('😀😀CACHE VALUE ===', cacheValue);

        if (!cacheValue || Number(cacheValue) <= 0) {
          await redisHelpers.delHashFieldRedis(
            CATEGORIZED_AUDIO_STREAMS_KEY,
            getCategorizedAudioStreamsKey(audioId),
          );
          await initMergePlaylistJob({ audioId, key, maxAudioQuality });
          await updateAudioAssetsStatus(audioId, 'ready', `${audioQuality}`);
        }
      }
      if (job.name === RENDITION_QUEUE_NAME.renditionMergePlaylistJob) {
        const { audioId, key, maxAudioQuality } = job.data as RenditionMergePlaylistJobDataType;

        const audioQualities = getPossibleQualitiesFromMaxQuality(maxAudioQuality);

        await generateMasterPlaylist(key, audioQualities);
        await initValidateAndMovePlaylistJob({ audioId, audioQualities, key });
      }
      if (job.name === RENDITION_QUEUE_NAME.renditionValidateAndMovePlaylistJob) {
        const { audioId, key, audioQualities } =
          job.data as RenditionValidateAndMovePlaylistJobDataType;
        const [isAudioQualityOk, isAccCodecsOk] = await Promise.all([
          checkAudioQuality(key, audioQualities),
          checkSegmentAccCodecs(key, 64),
        ]);
        if (isAudioQualityOk && isAccCodecsOk) {
          await moveFromTempToProcessed(key);
          await updateMusicStatus(audioId, 'published');

          await Promise.all(
            audioQualities.map((q) => updateAudioAssetsStatus(audioId, 'published', `${q}`)),
          );
        } else {
          await redisHelpers.incrHashFieldRedis(RENDITION_FAILURE_COUNT, key, 1);
          await initBgRenditionJob({ audioId, key });
        }
      }
    } catch (error) {
      console.error('Error ===', error);
    }
  },
  defaultWorkerConfig,
);

// Event listeners in BullMQ are for lifecycle events ('completed', 'failed'), not job names
renditionWorker.on('completed', (job) => {
  console.log(`Job ${job.id}-${job.name} completed successfully`);
});

renditionWorker.on('failed', (job, err) => {
  console.error(`Job ${job?.id}-${job?.name} failed:`, err.message);
});
