import { defaultWorkerConfig } from '@/config/queueAndWorker.js';
import { BG_RENDITION_QUEUE_NAME } from '@/constants/queue.js';
import { initRenditionCategorizationJob } from '@/queue/rendition.queue.js';
import { updateMusicStatus } from '@/services/music.services.js';
import type { AudioMeta, BgRenditionJobDataType } from '@/types/index.js';
import { Job, Worker } from 'bullmq';

export const bgRenditionWorker = new Worker<BgRenditionJobDataType>(
  BG_RENDITION_QUEUE_NAME.name,
  async (job: Job<BgRenditionJobDataType>) => {
    // Check job.name if this queue handles multiple job types
    if (job.name === BG_RENDITION_QUEUE_NAME.renditionJob) {
      console.log('STARTED ===========', job.name);

      const { audioId, key } = job.data;
      console.log(`Processing audioId=${audioId}, key=${key}`);
      const music = await updateMusicStatus(audioId, 'processing');
      if (!music || !music.meta) {
        throw new Error('Music not found or missing meta');
      }
      await initRenditionCategorizationJob({ audioId, key, meta: music.meta as AudioMeta });
      console.log('COMPLETED ===========', job.name);
    }
  },
  defaultWorkerConfig,
);

// Event listeners in BullMQ are for lifecycle events ('completed', 'failed'), not job names
bgRenditionWorker.on('completed', (job) => {
  console.log(`Job ${job.id} completed successfully`);
});

bgRenditionWorker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});
