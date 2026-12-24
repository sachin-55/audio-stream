import { spawn } from 'node:child_process';

type AudioMeta = {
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
