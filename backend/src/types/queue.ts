import type { AudioMeta, BitRateType } from './index.js';

export type BgRenditionJobDataType = {
  audioId: number;
  key: string;
};
export type RenditionCategorizationJobDataType = {
  audioId: number;
  key: string;
  meta: AudioMeta;
};

export type RenditionPlaylistCreationJobDataType = {
  audioId: number;
  key: string;
  audioQuality: BitRateType;
  maxAudioQuality: BitRateType;
};
export type RenditionMergePlaylistJobDataType = {
  audioId: number;
  key: string;
  maxAudioQuality: BitRateType;
};
export type RenditionValidateAndMovePlaylistJobDataType = {
  audioId: number;
  key: string;
  audioQualities: BitRateType[];
};
