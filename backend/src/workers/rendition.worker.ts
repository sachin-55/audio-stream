import { defaultWorkerConfig } from '@/config/queueAndWorker.js';
import { ALLOWED_AUDIO_BITRATES_MAP } from '@/constants/index.js';
import { RENDITION_QUEUE_NAME } from '@/constants/queue.js';
import {
  createTempDirectoryForBitValues,
  generateMasterPlaylist,
  runFFmpegHLS,
} from '@/helpers/audio.helpers.js';
import { redisHelpers } from '@/helpers/redis.helpers.js';
import { initCreatePlaylistJob, initMergePlaylistJob } from '@/queue/rendition.queue.js';
import type {
  BitRateType,
  RenditionCategorizationJobDataType,
  RenditionPlaylistCreationJobDataType,
} from '@/types/index.js';
import type { RenditionMergePlaylistJobDataType } from '@/types/queue.js';
import { Job, Worker } from 'bullmq';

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
>(
  RENDITION_QUEUE_NAME.name,
  async (
    job: Job<
      | RenditionCategorizationJobDataType
      | RenditionPlaylistCreationJobDataType
      | RenditionMergePlaylistJobDataType
    >,
  ) => {
    if (job.name === RENDITION_QUEUE_NAME.renditionCategorizeJob) {
      console.log('STARTED ===========', job.name);

      const { audioId, key, meta } = job.data as RenditionCategorizationJobDataType;

      const { bit_rate } = meta.stream;

      const allowedBitrates = getAllowedBitrates(bit_rate);

      const maxAudioQuality = Math.max(...allowedBitrates.values());
      let count = 0;
      for (const [_, bitrateValue] of allowedBitrates.entries()) {
        await createTempDirectoryForBitValues(key, `${bitrateValue}k`);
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
      redisHelpers.incrHashFieldRedis(
        CATEGORIZED_AUDIO_STREAMS_KEY,
        getCategorizedAudioStreamsKey(audioId),
        count,
      );
      console.log('COMPLETED ===========', job.name);
    }
    if (job.name === RENDITION_QUEUE_NAME.renditionCreatePlaylistJob) {
      console.log('STARTED ===========', job.name);

      const { audioId, audioQuality, key, maxAudioQuality } =
        job.data as RenditionPlaylistCreationJobDataType;
      // 2. Run FFmpeg HLS transcoding

      await runFFmpegHLS(key, audioQuality);

      redisHelpers.incrHashFieldRedis(
        CATEGORIZED_AUDIO_STREAMS_KEY,
        getCategorizedAudioStreamsKey(audioId),
        -1,
      );
      const cacheValue = await redisHelpers.getHashFieldRedis(
        CATEGORIZED_AUDIO_STREAMS_KEY,
        getCategorizedAudioStreamsKey(audioId),
      );
      if (cacheValue && Number(cacheValue) <= 0) {
        await redisHelpers.delHashFieldRedis(
          CATEGORIZED_AUDIO_STREAMS_KEY,
          getCategorizedAudioStreamsKey(audioId),
        );
        await initMergePlaylistJob({ audioId, key, maxAudioQuality });
        // 3. Update DB status -> 'completed'
      }
      console.log('COMPLETED ===========', job.name);
    }
    if (job.name === RENDITION_QUEUE_NAME.renditionMergePlaylistJob) {
      console.log('STARTED ===========', job.name);

      const { audioId, key, maxAudioQuality } = job.data as RenditionMergePlaylistJobDataType;

      const audioQualities = getPossibleQualitiesFromMaxQuality(maxAudioQuality);

      await generateMasterPlaylist(key, audioQualities);
      console.log('COMPLETED ===========', job.name);
    }
  },
  defaultWorkerConfig,
);

// Event listeners in BullMQ are for lifecycle events ('completed', 'failed'), not job names
renditionWorker.on('completed', (job) => {
  console.log(`Job ${job.id} completed successfully`);
});

renditionWorker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});
