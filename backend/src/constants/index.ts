import type { BitRateType } from '@/types/index.js';

export { HTTP_STATUS_CODES } from './httpStatusCodes.js';

export const AUDIO_BITRATES = [64, 128, 192, 256, 320] as const;

export const ALLOWED_AUDIO_BITRATES_MAP = new Map<number, BitRateType>([
  [64000, 64],
  [128000, 128],
  [192000, 192],
  [256000, 256],
  [320000, 320],
]);
