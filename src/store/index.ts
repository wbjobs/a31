import { create } from 'zustand';
import type { VideoFileInfo, DecodeProgress, EncodeProgress, DoodleData, Stroke, WatermarkConfig, WatermarkProgress } from '@/types';

interface AppState {
  videoInfo: VideoFileInfo | null;
  decodeProgress: DecodeProgress;
  encodeProgress: EncodeProgress;
  selectedFrameIndex: number | null;
  doodles: Map<number, DoodleData>;
  ffmpegLoaded: boolean;
  watermarkConfig: WatermarkConfig | null;
  watermarkProgress: WatermarkProgress;

  setVideoInfo: (info: VideoFileInfo | null) => void;
  setDecodeProgress: (progress: DecodeProgress) => void;
  setEncodeProgress: (progress: EncodeProgress) => void;
  setSelectedFrameIndex: (index: number | null) => void;
  setDoodle: (frameIndex: number, doodle: DoodleData) => void;
  removeDoodle: (frameIndex: number) => void;
  setFfmpegLoaded: (loaded: boolean) => void;
  setWatermarkConfig: (config: WatermarkConfig | null) => void;
  setWatermarkProgress: (progress: WatermarkProgress) => void;
  reset: () => void;
}

const initialState = {
  videoInfo: null as VideoFileInfo | null,
  decodeProgress: { current: 0, total: 0, isDecoding: false } as DecodeProgress,
  encodeProgress: { current: 0, total: 0, isEncoding: false, stage: 'render' as const } as EncodeProgress,
  selectedFrameIndex: null as number | null,
  doodles: new Map<number, DoodleData>(),
  ffmpegLoaded: false,
  watermarkConfig: null as WatermarkConfig | null,
  watermarkProgress: { current: 0, total: 0, currentFrame: 0, stage: 'calculating' as const } as WatermarkProgress,
};

export const useStore = create<AppState>((set) => ({
  ...initialState,

  setVideoInfo: (info) => set({ videoInfo: info }),
  setDecodeProgress: (progress) => set({ decodeProgress: progress }),
  setEncodeProgress: (progress) => set({ encodeProgress: progress }),
  setSelectedFrameIndex: (index) => set({ selectedFrameIndex: index }),
  setFfmpegLoaded: (loaded) => set({ ffmpegLoaded: loaded }),

  setDoodle: (frameIndex, doodle) =>
    set((state) => {
      const newDoodles = new Map(state.doodles);
      newDoodles.set(frameIndex, doodle);
      return { doodles: newDoodles };
    }),

  removeDoodle: (frameIndex) =>
    set((state) => {
      const newDoodles = new Map(state.doodles);
      newDoodles.delete(frameIndex);
      return { doodles: newDoodles };
    }),

  setWatermarkConfig: (config) => set({ watermarkConfig: config }),
  setWatermarkProgress: (progress) => set({ watermarkProgress: progress }),

  reset: () => set(initialState),
}));
