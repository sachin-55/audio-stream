import { envConfig } from '@/config/env.config.js';
import type { AudioMeta, BitRateType } from '@/types/index.js';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { AUDIO_BITRATES } from '@/constants/index.js';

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
