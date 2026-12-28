import { defaultQueueConfig } from '@/config/queueAndWorker.js';
import { RENDITION_QUEUE_NAME } from '@/constants/queue.js';
import type {
  RenditionCategorizationJobDataType,
  RenditionPlaylistCreationJobDataType,
} from '@/types/index.js';
import type {
  RenditionMergePlaylistJobDataType,
  RenditionValidateAndMovePlaylistJobDataType,
} from '@/types/queue.js';
import { Queue } from 'bullmq';

export const renditionQueue = new Queue<
  | RenditionCategorizationJobDataType
  | RenditionPlaylistCreationJobDataType
  | RenditionMergePlaylistJobDataType
  | RenditionValidateAndMovePlaylistJobDataType
>(RENDITION_QUEUE_NAME.name, defaultQueueConfig);

export const initRenditionCategorizationJob = (data: RenditionCategorizationJobDataType) => {
  console.log('QUEUED ===>', RENDITION_QUEUE_NAME.renditionCategorizeJob);

  return renditionQueue.add(RENDITION_QUEUE_NAME.renditionCategorizeJob, data);
};

export const initCreatePlaylistJob = (
  data: RenditionPlaylistCreationJobDataType,
  delay: number = 300,
) => {
  console.log('QUEUED ===>', RENDITION_QUEUE_NAME.renditionCreatePlaylistJob);

  return renditionQueue.add(RENDITION_QUEUE_NAME.renditionCreatePlaylistJob, data, { delay });
};

export const initMergePlaylistJob = (
  data: RenditionMergePlaylistJobDataType,
  delay: number = 300,
) => {
  console.log('QUEUED ===>', RENDITION_QUEUE_NAME.renditionMergePlaylistJob);

  return renditionQueue.add(RENDITION_QUEUE_NAME.renditionMergePlaylistJob, data, { delay });
};
export const initValidateAndMovePlaylistJob = (
  data: RenditionValidateAndMovePlaylistJobDataType,
) => {
  console.log('QUEUED ===>', RENDITION_QUEUE_NAME.renditionValidateAndMovePlaylistJob);

  return renditionQueue.add(RENDITION_QUEUE_NAME.renditionValidateAndMovePlaylistJob, data);
};
