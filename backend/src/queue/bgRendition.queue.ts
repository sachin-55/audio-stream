import { defaultQueueConfig } from '@/config/queueAndWorker.js';
import { BG_RENDITION_QUEUE_NAME } from '@/constants/queue.js';
import type { BgRenditionJobDataType } from '@/types/index.js';
import { Queue } from 'bullmq';

export const bgRenditionQueue = new Queue<BgRenditionJobDataType>(
  BG_RENDITION_QUEUE_NAME.name,
  defaultQueueConfig,
);

export const initBgRenditionJob = (data: BgRenditionJobDataType) => {
  console.log('QUEUED ===>', BG_RENDITION_QUEUE_NAME.renditionJob);

  return bgRenditionQueue.add(BG_RENDITION_QUEUE_NAME.renditionJob, data, { delay: 300 });
};
