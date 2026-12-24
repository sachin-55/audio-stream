import { BG_RENDITION_QUEUE_NAME, type BgRenditionJobDataType } from '@/queue/bgRendition.queue.js';
import { Job, Worker } from 'bullmq';
import { defaultWorkerConfig } from './index.js';

export const bgRenditionWorker = new Worker<BgRenditionJobDataType>(
  BG_RENDITION_QUEUE_NAME,
  async (job: Job<BgRenditionJobDataType>) => {
    // Check job.name if this queue handles multiple job types
    if (job.name === 'rendition') {
      const { audioId, key } = job.data;
      console.log(`Processing audioId=${audioId}, key=${key}`);

      // 1. Update DB status -> 'processing'
      // 2. Run FFmpeg HLS transcoding
      // 3. Update DB status -> 'completed'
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
