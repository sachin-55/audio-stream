import { Queue } from 'bullmq';
import { defaultQueueConfig } from './index.js';

export const BG_RENDITION_QUEUE_NAME = 'bgRendition';

export type BgRenditionJobDataType = {
  audioId: number;
  key: string;
};

export const bgRenditionQueue = new Queue<BgRenditionJobDataType>(
  BG_RENDITION_QUEUE_NAME,
  defaultQueueConfig,
);

export const sendBgRenditionJob = (data: BgRenditionJobDataType) => {
  return bgRenditionQueue.add('rendition', data, { delay: 300 });
};
