export interface VideoFileInfo {
  id: string;
  name: string;
  size: number;
  duration: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  totalFrames: number;
  originalBlob: Blob;
  fileHash: string;
}

export interface VideoFrame {
  id: string;
  videoId: string;
  frameIndex: number;
  yuvData: ArrayBuffer;
  width: number;
  height: number;
  isCompressed?: boolean;
  originalSize?: number;
  compressedSize?: number;
}

export interface Stroke {
  id: string;
  color: string;
  size: number;
  tool: 'pen' | 'eraser';
  points: Array<{ x: number; y: number }>;
}

export interface DoodleData {
  id: string;
  frameIndex: number;
  strokes: Stroke[];
  canvasWidth: number;
  canvasHeight: number;
  createdAt: number;
}

export interface DecodeProgress {
  current: number;
  total: number;
  isDecoding: boolean;
}

export interface EncodeProgress {
  current: number;
  total: number;
  isEncoding: boolean;
  stage: 'render' | 'encode' | 'concat';
}

export interface FingerprintResult {
  original: { fileHash: string; frameHashes: string[] };
  modified: { fileHash: string; frameHashes: string[] };
  diffFrames: number[];
  matchPercentage: number;
  matchPercentageStr: string;
}

export interface WatermarkConfig {
  id: string;
  startFrame: number;
  endFrame: number;
  watermarkImage: ArrayBuffer;
  watermarkWidth: number;
  watermarkHeight: number;
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
  baseOpacity: number;
  createdAt: number;
}

export interface WatermarkResult {
  frameIndex: number;
  avgLuminance: number;
  adjustedOpacity: number;
  applied: boolean;
}

export interface WatermarkProgress {
  current: number;
  total: number;
  currentFrame: number;
  stage: 'calculating' | 'applying' | 'complete';
}
