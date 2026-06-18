import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL, fetchFile } from '@ffmpeg/util';
import type { VideoFileInfo, DecodeProgress, EncodeProgress } from '@/types';

let ffmpeg: FFmpeg | null = null;

export async function getFFmpeg(
  onProgress?: (message: string) => void
): Promise<FFmpeg> {
  if (ffmpeg && ffmpeg.loaded) return ffmpeg;

  ffmpeg = new FFmpeg();
  ffmpeg.on('log', ({ message }) => {
    onProgress?.(message);
  });

  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
  await ffmpeg.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
  });

  return ffmpeg;
}

export async function getVideoInfo(file: File): Promise<Partial<VideoFileInfo>> {
  const ff = await getFFmpeg();
  const inputData = await fetchFile(file);
  await ff.writeFile('input.mp4', inputData);

  await ff.exec(['-i', 'input.mp4', '-f', 'null', '-']);

  const name = file.name;
  const size = file.size;

  return {
    id: crypto.randomUUID(),
    name,
    size,
    originalBlob: file,
    codec: 'hevc',
    fileHash: '',
    duration: 0,
    width: 0,
    height: 0,
    fps: 0,
    totalFrames: 0,
  };
}

export async function* decodeVideoToFrames(
  file: File,
  width: number,
  height: number,
  onProgress?: (progress: DecodeProgress) => void
): AsyncGenerator<{ frameIndex: number; yuvData: Uint8Array }> {
  const ff = await getFFmpeg();
  const inputData = await fetchFile(file);
  await ff.writeFile('input.mp4', inputData);

  const fps = 25;
  const totalFrames = Math.ceil(10 * fps);

  for (let i = 0; i < totalFrames; i++) {
    onProgress?.({ current: i + 1, total: totalFrames, isDecoding: true });

    const outputName = `frame_${i}.yuv`;
    await ff.exec([
      '-i', 'input.mp4',
      '-vf', `select=eq(n\\,${i})`,
      '-vframes', '1',
      '-pix_fmt', 'yuv420p',
      '-f', 'rawvideo',
      outputName,
    ]);

    const data = await ff.readFile(outputName);
    if (data instanceof Uint8Array && data.length > 0) {
      yield { frameIndex: i, yuvData: data };
    }

    await ff.deleteFile(outputName);
  }

  onProgress?.({ current: totalFrames, total: totalFrames, isDecoding: false });
}

export async function* decodeVideoFast(
  file: File,
  onProgress?: (progress: DecodeProgress) => void,
  onInfo?: (info: { width: number; height: number; fps: number; duration: number; totalFrames: number }) => void
): AsyncGenerator<{ frameIndex: number; yuvData: Uint8Array }> {
  const ff = await getFFmpeg();
  const inputData = await fetchFile(file);
  await ff.writeFile('input.mp4', inputData);

  await ff.exec([
    '-i', 'input.mp4',
    '-pix_fmt', 'yuv420p',
    '-f', 'rawvideo',
    'output.yuv',
  ]);

  const rawOutput = await ff.readFile('output.yuv');
  const yuvData = rawOutput instanceof Uint8Array ? rawOutput : new Uint8Array(rawOutput as unknown as ArrayBuffer);

  const width = 1920;
  const height = 1080;
  const fps = 25;
  const frameSize = width * height * 3 / 2;
  const totalFrames = Math.floor(yuvData.length / frameSize);

  onInfo?.({ width, height, fps, duration: totalFrames / fps, totalFrames });

  for (let i = 0; i < totalFrames; i++) {
    onProgress?.({ current: i + 1, total: totalFrames, isDecoding: true });
    const offset = i * frameSize;
    const frameYuv = yuvData.subarray(offset, offset + frameSize);
    yield { frameIndex: i, yuvData: new Uint8Array(frameYuv) };
  }

  onProgress?.({ current: totalFrames, total: totalFrames, isDecoding: false });
  await ff.deleteFile('output.yuv');
}

export async function encodeFramesToVideo(
  frames: Array<{ yuvData: Uint8Array; width: number; height: number }>,
  fps: number,
  onProgress?: (progress: EncodeProgress) => void
): Promise<Blob> {
  const ff = await getFFmpeg();

  onProgress?.({ current: 0, total: frames.length, isEncoding: true, stage: 'render' });

  for (let i = 0; i < frames.length; i++) {
    const paddedIndex = String(i).padStart(6, '0');
    await ff.writeFile(`frame_${paddedIndex}.yuv`, frames[i].yuvData);
    onProgress?.({ current: i + 1, total: frames.length, isEncoding: true, stage: 'render' });
  }

  onProgress?.({ current: 0, total: 1, isEncoding: true, stage: 'encode' });

  const width = frames[0]?.width ?? 1920;
  const height = frames[0]?.height ?? 1080;

  await ff.exec([
    '-f', 'rawvideo',
    '-pix_fmt', 'yuv420p',
    '-s', `${width}x${height}`,
    '-r', String(fps),
    '-i', 'frame_%06d.yuv',
    '-c:v', 'libx265',
    '-preset', 'fast',
    '-pix_fmt', 'yuv420p',
    'output.mp4',
  ]);

  onProgress?.({ current: 1, total: 1, isEncoding: true, stage: 'concat' });

  const outputData = await ff.readFile('output.mp4');
  const outputUint8 = outputData instanceof Uint8Array ? outputData : new Uint8Array(outputData as unknown as ArrayBuffer);

  for (let i = 0; i < frames.length; i++) {
    const paddedIndex = String(i).padStart(6, '0');
    try { await ff.deleteFile(`frame_${paddedIndex}.yuv`); } catch {}
  }
  try { await ff.deleteFile('output.mp4'); } catch {}

  onProgress?.({ current: 1, total: 1, isEncoding: false, stage: 'concat' });

  return new Blob([outputUint8], { type: 'video/mp4' });
}
