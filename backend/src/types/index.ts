import type { AUDIO_BITRATES } from '@/constants/index.js';

export type {
  BgRenditionJobDataType,
  RenditionCategorizationJobDataType,
  RenditionPlaylistCreationJobDataType,
} from './queue.js';

export type AudioMeta = {
  format: {
    duration: number;
    format_name: string;
    size: number;
  };
  stream: {
    codec_name: string;
    sample_rate: number;
    channels: number;
    bit_rate: number;
  };
};

export type BitRateType = (typeof AUDIO_BITRATES)[number];
