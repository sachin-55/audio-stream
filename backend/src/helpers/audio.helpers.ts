import { envConfig } from '@/config/env.config.js';
import type { AudioMeta, BitRateType } from '@/types/index.js';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { access, mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { AUDIO_BITRATES } from '@/constants/index.js';
import type { AudioAssetsType } from '@/modelSchema/audioAssets.js';

export const getAudioMeta = async (filePath: string): Promise<AudioMeta> => {
  return new Promise((resolve, reject) => {
    const args = [
      '-v',
      'error',
      // '-select_streams',
      // 'a:0', // Pick the first audio stream only
      '-show_entries',
      'format=duration,size,format_name',
      '-show_entries',
      'stream=codec_name,sample_rate,channels,bit_rate',
      '-of',
      'json',
      filePath,
    ];

    const ffprobe = spawn('ffprobe', args);

    let stdout = '';
    let stderr = '';

    ffprobe.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    ffprobe.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    ffprobe.on('error', (err) => {
      reject(new Error(`Failed to start ffprobe: ${err.message}`));
    });

    ffprobe.on('close', (code) => {
      if (code !== 0) {
        return reject(new Error(`ffprobe exited with code ${code}: ${stderr.trim()}`));
      }

      try {
        const parsed = JSON.parse(stdout);
        const rawFormat = parsed.format;
        const rawStream = parsed.streams?.[0];

        if (!rawFormat || !rawStream) {
          return reject(new Error('No valid audio stream found in file'));
        }

        // ffprobe returns numbers (duration, size, sample_rate, bit_rate) as strings
        resolve({
          format: {
            duration: Number(rawFormat.duration) || 0,
            format_name: String(rawFormat.format_name ?? ''),
            size: Number(rawFormat.size) || 0,
          },
          stream: {
            codec_name: String(rawStream.codec_name ?? ''),
            sample_rate: Number(rawStream.sample_rate) || 0,
            channels: Number(rawStream.channels) || 0,
            bit_rate: Number(rawStream.bit_rate ?? rawFormat.bit_rate) || 0,
          },
        });
      } catch (err) {
        reject(new Error(`Failed to parse ffprobe JSON output: ${(err as Error).message}`));
      }
    });
  });
};

export const runFFmpegHLS = async (fileKey: string, audioQuality: BitRateType) => {
  return new Promise((resolve, reject) => {
    const root = envConfig.ROOTS;
    const temp = envConfig.TEMP_KEY;
    const uploads = envConfig.UPLOADS_KEY;

    const audioFilePath = path.resolve(root, uploads, fileKey);

    const tempPath = path.resolve(root, temp);

    const resultPath = path.resolve(tempPath, fileKey, `${audioQuality}k`);

    const args = [
      '-hide_banner',
      '-y',
      '-i',
      audioFilePath,
      '-map',
      '0:a:0',
      '-vn',
      '-c:a',
      'aac',
      '-b:a',
      `${audioQuality}k`,
      '-ac',
      '2',
      '-ar',
      '44100',
      '-hls_time',
      '4',
      '-hls_playlist_type',
      'vod',
      '-hls_flags',
      'independent_segments',
      '-hls_segment_filename',
      `${resultPath}/segment_%03d.ts`,
      `${resultPath}/playlist.m3u8`,
    ];

    const ffmpeg = spawn('ffmpeg', args);

    let stdout = '';
    let stderr = '';

    ffmpeg.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    ffmpeg.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    ffmpeg.on('error', (err) => {
      reject(new Error(`Failed to start ffmpeg: ${err.message}`));
    });

    ffmpeg.on('close', (code) => {
      if (code !== 0) {
        return reject(new Error(`ffmpeg exited with code ${code}: ${stderr.trim()}`));
      }

      resolve({
        playlist: path.join(resultPath, 'playlist.m3u8'),
      });
    });
  });
};

const getBandwidth = (bitrate: BitRateType): number => {
  // Estimated peak bandwidth, not merely nominal audio bitrate.
  return Math.ceil(bitrate * 1.1 * 1000);
};

export const generateMasterPlaylist = async (
  fileKey: string,
  audioQualities: BitRateType[],
): Promise<string> => {
  const root = envConfig.ROOTS;
  const temp = envConfig.TEMP_KEY;

  const outputDirectory = path.resolve(root, temp, fileKey);
  const masterFilePath = path.join(outputDirectory, 'master.m3u8');

  if (audioQualities.length === 0) {
    throw new Error('At least one audio quality is required.');
  }

  // Remove duplicates and validate qualities.
  const uniqueQualities = [...new Set(audioQualities)];

  for (const quality of uniqueQualities) {
    if (!AUDIO_BITRATES.includes(quality)) {
      throw new Error(`Unsupported audio bitrate: ${quality}`);
    }
  }

  // Keep renditions ordered from lowest to highest.
  uniqueQualities.sort((a, b) => a - b);

  await mkdir(outputDirectory, { recursive: true });

  const playlist = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    '',
    ...uniqueQualities.flatMap((quality) => [
      `#EXT-X-STREAM-INF:BANDWIDTH=${getBandwidth(quality)},CODECS="mp4a.40.2"`,
      `${quality}k/playlist.m3u8`,
      '',
    ]),
  ].join('\n');

  await writeFile(masterFilePath, playlist, 'utf8');

  return masterFilePath;
};

export const createTempDirectoryForBitValues = async (key: string, quality: string) => {
  const root = envConfig.ROOTS;
  const temp = envConfig.TEMP_KEY;

  const outputDirectory = path.resolve(root, temp, key, quality);

  await mkdir(outputDirectory, { recursive: true });
};

export const checkAudioQuality = async (key: string, qualities: BitRateType[]) => {
  const root = envConfig.ROOTS;
  const temp = envConfig.TEMP_KEY;

  const outputParentDirectory = path.resolve(root, temp, key);

  for (const quality of qualities) {
    const qualityDirectory = path.join(outputParentDirectory, `${quality}k`);

    const playlistPath = path.join(qualityDirectory, 'playlist.m3u8');

    console.log(`Checking ${quality}k`);

    try {
      // 1. Check whether playlist exists and is not empty.
      await access(playlistPath);

      const playlistContent = await readFile(playlistPath, 'utf8');

      if (!playlistContent.trim()) {
        throw new Error('Playlist is empty.');
      }

      // 2. Check whether playlist is completed.
      if (!playlistContent.includes('#EXT-X-ENDLIST')) {
        throw new Error('Playlist is incomplete.');
      }

      // 3. Check whether at least one TS segment exists.
      const files = await readdir(qualityDirectory, {
        withFileTypes: true,
      });

      const hasSegments = files.some((file) => file.isFile() && file.name.endsWith('.ts'));

      if (!hasSegments) {
        throw new Error('No TS segments found.');
      }

      console.log(`${quality}k OK`);
    } catch (error) {
      console.error(`${quality}k validation failed:`, error);

      return false;
    }
  }

  return true;
};

export const checkSegmentAccCodecs = async (key: string, quality: BitRateType) => {
  const root = envConfig.ROOTS;
  const temp = envConfig.TEMP_KEY;

  const outputDirectory = path.resolve(root, temp, key, `${quality}k`);

  const files = await readdir(outputDirectory, {
    withFileTypes: true,
  });

  const tsFiles = files.filter((file) => file.isFile() && file.name.endsWith('.ts'));

  for (const file of tsFiles) {
    const filePath = path.join(outputDirectory, file.name);

    const meta = await getAudioMeta(filePath);

    if (meta.stream.codec_name !== 'aac') {
      console.error(`${quality}k validation failed: Invalid codec name.`);

      return false;
    }
  }

  return true;
};

export const moveFromTempToProcessed = async (key: string) => {
  const root = envConfig.ROOTS;
  const processed = envConfig.PROCESSED_KEY;
  const temp = envConfig.TEMP_KEY;

  // FROM THIS DIRECTORY MOVE all including key to output
  const inputDirectory = path.resolve(root, temp, key);
  const outputDirectory = path.resolve(root, processed, key);

  // 1. Ensure temporary directory exists.
  const inputStats = await stat(inputDirectory);

  if (!inputStats.isDirectory()) {
    throw new Error(`Source is not a directory: ${inputDirectory}`);
  }

  // 2. Ensure processed parent directory exists.
  await mkdir(path.dirname(outputDirectory), {
    recursive: true,
  });
  // 3. Prevent accidentally overwriting existing output.
  try {
    await stat(outputDirectory);
    throw new Error(`Output already exists: ${outputDirectory}`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }

  // 4. Move entire directory.
  await rename(inputDirectory, outputDirectory);

  return outputDirectory;
};

export const handleMasterFileReplace = (fileContent: string, audioId: number): string => {
  return fileContent.replace(
    /^(\d+)k\/playlist\.m3u8$/gm,
    (_match, quality: string) => `/api/v1/musics/${audioId}/hls/${quality}/playlist`,
  );
};

export const handlePlaylistM3U8Replace = (
  fileContent: string,
  audioId: number,
  quality: AudioAssetsType['quality'],
): string => {
  return fileContent.replace(
    /^segment_(\d+\.ts)$/gm,
    (_match, fileName: string) => `/api/v1/music/${audioId}/hls/${quality}/segment_${fileName}`,
  );
};
