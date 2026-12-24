import { defaultQueueConfig } from '@/config/queueAndWorker.js';
import { BG_RENDITION_QUEUE_NAME } from '@/constants/queue.js';
import type { BgRenditionJobDataType } from '@/types/index.js';
import { Queue } from 'bullmq';

export const bgRenditionQueue = new Queue<BgRenditionJobDataType>(
  BG_RENDITION_QUEUE_NAME,
  defaultQueueConfig,
);

export const sendBgRenditionJob = (data: BgRenditionJobDataType) => {
  return bgRenditionQueue.add('rendition', data, { delay: 300 });
};
