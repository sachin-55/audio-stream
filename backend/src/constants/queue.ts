export const BG_RENDITION_QUEUE_NAME = { name: 'bgRendition', renditionJob: 'rendition' };
export const RENDITION_QUEUE_NAME = {
  name: 'rendition',
  renditionCategorizeJob: 'rendition-categorize',
  renditionCreatePlaylistJob: 'rendition-create-playlist',
  renditionMergePlaylistJob: 'rendition-merge-playlist',
  renditionValidateAndMovePlaylistJob: 'rendition-validate-and-move-playlist',
};
export const MOVE_RENDITION_FILES_QUEUE_NAME = {
  name: 'move-to-processed-folder',
  moveFromTempToStorageJob: 'move-from-temp-to-storage',
};
