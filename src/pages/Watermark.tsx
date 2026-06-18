import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Upload, Play, Square, Eye, Droplets, MapPin, Image } from 'lucide-react';
import { useStore } from '@/store';
import { getFrameByIndex, saveFrame } from '@/utils/db';
import { yuvFrameToImageData } from '@/utils/yuv';
import {
  loadWatermarkImage,
  calculateAdaptiveOpacity,
  getWatermarkPosition,
  applyWatermarkToFrame,
} from '@/utils/watermark';
import type { VideoFrame, WatermarkConfig, WatermarkProgress } from '@/types';

type WatermarkPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';

const POSITION_OPTIONS: { value: WatermarkPosition; label: string }[] = [
  { value: 'top-left', label: '左上' },
  { value: 'top-right', label: '右上' },
  { value: 'bottom-left', label: '左下' },
  { value: 'bottom-right', label: '右下' },
  { value: 'center', label: '居中' },
];

export default function WatermarkPage() {
  const navigate = useNavigate();
  const { videoInfo, setWatermarkProgress } = useStore();

  const [startFrame, setStartFrame] = useState(0);
  const [endFrame, setEndFrame] = useState(0);
  const [watermarkFile, setWatermarkFile] = useState<File | null>(null);
  const [watermarkData, setWatermarkData] = useState<{
    imageData: ImageData;
    width: number;
    height: number;
    buffer: ArrayBuffer;
  } | null>(null);
  const [position, setPosition] = useState<WatermarkPosition>('bottom-right');
  const [baseOpacity, setBaseOpacity] = useState(0.3);
  const [adaptiveEnabled, setAdaptiveEnabled] = useState(true);
  const [previewFrame, setPreviewFrame] = useState<VideoFrame | null>(null);
  const [previewFrameIndex, setPreviewFrameIndex] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<WatermarkProgress>({
    current: 0,
    total: 0,
    currentFrame: 0,
    stage: 'calculating',
  });
  const [luminanceMap, setLuminanceMap] = useState<Map<number, number>>(new Map());
  const [results, setResults] = useState<Map<number, { avgLuminance: number; adjustedOpacity: number }>>(new Map());

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const abortRef = useRef(false);

  useEffect(() => {
    if (!videoInfo) return;
    setEndFrame(Math.max(0, videoInfo.totalFrames - 1));
  }, [videoInfo]);

  useEffect(() => {
    if (!videoInfo) return;

    const worker = new Worker(
      new URL('@/workers/luminance.worker.ts', import.meta.url),
      { type: 'module' }
    );

    worker.onmessage = (e) => {
      const { type, frameIndex, avgLuminance, error } = e.data;

      if (type === 'luminance-result') {
        setLuminanceMap(prev => {
          const next = new Map(prev);
          next.set(frameIndex, avgLuminance);
          return next;
        });

        const adjustedOpacity = adaptiveEnabled
          ? calculateAdaptiveOpacity(avgLuminance, baseOpacity)
          : baseOpacity;

        setResults(prev => {
          const next = new Map(prev);
          next.set(frameIndex, { avgLuminance, adjustedOpacity });
          return next;
        });
      } else if (type === 'luminance-error') {
        console.error(`Luminance calculation error for frame ${frameIndex}:`, error);
      }
    };

    workerRef.current = worker;

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [videoInfo, adaptiveEnabled, baseOpacity]);

  useEffect(() => {
    if (!videoInfo) return;
    loadFrameForPreview(previewFrameIndex);
  }, [videoInfo, previewFrameIndex]);

  useEffect(() => {
    if (!previewFrame || !previewCanvasRef.current) return;

    const canvas = previewCanvasRef.current;
    canvas.width = previewFrame.width;
    canvas.height = previewFrame.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const yuv = new Uint8Array(previewFrame.yuvData);
    const imageData = yuvFrameToImageData(yuv, previewFrame.width, previewFrame.height);
    ctx.putImageData(imageData, 0, 0);

    if (watermarkData) {
      const lum = luminanceMap.get(previewFrameIndex);
      const opacity = lum !== undefined && adaptiveEnabled
        ? calculateAdaptiveOpacity(lum, baseOpacity)
        : baseOpacity;

      const pos = getWatermarkPosition(
        position,
        previewFrame.width,
        previewFrame.height,
        watermarkData.width,
        watermarkData.height
      );

      const wmCanvas = document.createElement('canvas');
      wmCanvas.width = watermarkData.width;
      wmCanvas.height = watermarkData.height;
      const wmCtx = wmCanvas.getContext('2d');
      if (wmCtx) {
        wmCtx.globalAlpha = opacity;
        wmCtx.putImageData(watermarkData.imageData, 0, 0);
        ctx.drawImage(wmCanvas, pos.x, pos.y);
      }
    }
  }, [previewFrame, watermarkData, position, baseOpacity, adaptiveEnabled, luminanceMap, previewFrameIndex]);

  const loadFrameForPreview = async (frameIdx: number) => {
    if (!videoInfo) return;
    const frame = await getFrameByIndex(videoInfo.id, frameIdx);
    if (frame) setPreviewFrame(frame);

    if (workerRef.current && !luminanceMap.has(frameIdx)) {
      const yuvCopy = new Uint8Array(frame.yuvData);
      workerRef.current.postMessage({
        type: 'calc-luminance',
        yuvData: yuvCopy.buffer,
        width: frame.width,
        height: frame.height,
        frameIndex: frameIdx,
      }, [yuvCopy.buffer]);
    }
  };

  const handleWatermarkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/png')) {
      alert('请上传 PNG 格式的水印图片');
      return;
    }

    setWatermarkFile(file);
    try {
      const data = await loadWatermarkImage(file);
      setWatermarkData(data);
    } catch (err) {
      console.error('Failed to load watermark:', err);
      alert('水印图片加载失败');
    }
  };

  const handleStartProcessing = async () => {
    if (!videoInfo || !watermarkData) return;

    const totalFrames = endFrame - startFrame + 1;
    if (totalFrames <= 0) {
      alert('帧范围无效');
      return;
    }

    abortRef.current = false;
    setIsProcessing(true);
    setProgress({
      current: 0,
      total: totalFrames,
      currentFrame: startFrame,
      stage: 'calculating',
    });

    const config: WatermarkConfig = {
      id: crypto.randomUUID(),
      startFrame,
      endFrame,
      watermarkImage: watermarkData.buffer,
      watermarkWidth: watermarkData.width,
      watermarkHeight: watermarkData.height,
      position,
      baseOpacity,
      createdAt: Date.now(),
    };

    const pendingLuminance: number[] = [];

    for (let i = startFrame; i <= endFrame; i++) {
      if (!luminanceMap.has(i)) {
        pendingLuminance.push(i);
      }
    }

    if (pendingLuminance.length > 0) {
      setProgress(p => ({ ...p, stage: 'calculating' }));

      for (let i = 0; i < pendingLuminance.length; i++) {
        if (abortRef.current) break;

        const frameIdx = pendingLuminance[i];
        const frame = await getFrameByIndex(videoInfo.id, frameIdx);

        if (frame && workerRef.current) {
          const yuvCopy = new Uint8Array(frame.yuvData);
          workerRef.current.postMessage({
            type: 'calc-luminance',
            yuvData: yuvCopy.buffer,
            width: frame.width,
            height: frame.height,
            frameIndex: frameIdx,
          }, [yuvCopy.buffer]);

          setProgress(p => ({
            ...p,
            current: i + 1,
            total: pendingLuminance.length,
            currentFrame: frameIdx,
          }));
        }

        await new Promise(resolve => setTimeout(resolve, 10));
      }

      await new Promise(resolve => setTimeout(resolve, 500));
    }

    setProgress({
      current: 0,
      total: totalFrames,
      currentFrame: startFrame,
      stage: 'applying',
    });

    const watermarkRgba = watermarkData.imageData.data;

    for (let idx = 0; idx < totalFrames; idx++) {
      if (abortRef.current) break;

      const frameIdx = startFrame + idx;
      const frame = await getFrameByIndex(videoInfo.id, frameIdx);

      if (frame) {
        const lum = luminanceMap.get(frameIdx) ?? 128;
        const opacity = adaptiveEnabled
          ? calculateAdaptiveOpacity(lum, baseOpacity)
          : baseOpacity;

        const pos = getWatermarkPosition(
          position,
          frame.width,
          frame.height,
          watermarkData.width,
          watermarkData.height
        );

        const frameYuv = new Uint8Array(frame.yuvData);
        const newYuv = applyWatermarkToFrame(
          frameYuv,
          frame.width,
          frame.height,
          watermarkRgba,
          watermarkData.width,
          watermarkData.height,
          pos,
          opacity
        );

        const updatedFrame: VideoFrame = {
          ...frame,
          yuvData: newYuv.buffer,
        };

        await saveFrame(updatedFrame);

        setResults(prev => {
          const next = new Map(prev);
          next.set(frameIdx, { avgLuminance: lum, adjustedOpacity: opacity });
          return next;
        });
      }

      setProgress(p => ({
        ...p,
        current: idx + 1,
        currentFrame: frameIdx,
      }));
    }

    setProgress(p => ({ ...p, stage: 'complete' }));
    setIsProcessing(false);
  };

  const handleStopProcessing = () => {
    abortRef.current = true;
    setIsProcessing(false);
  };

  const getStageLabel = (stage: WatermarkProgress['stage']) => {
    switch (stage) {
      case 'calculating': return '计算亮度';
      case 'applying': return '合成水印';
      case 'complete': return '完成';
    }
  };

  if (!videoInfo) {
    return (
      <div className="text-center py-20">
        <p className="text-text-secondary font-mono">请先上传并解码视频</p>
        <button onClick={() => navigate('/')} className="mt-4 px-6 py-2 bg-card text-accent font-mono rounded-lg border border-accent/30">
          前往上传
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-48px)]">
      <div className="flex items-center justify-between px-4 py-2 bg-card border-b border-border">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/frames')} className="flex items-center gap-1 text-text-secondary hover:text-accent transition-colors font-mono text-sm">
            <ArrowLeft size={16} /> 返回
          </button>
          <span className="font-mono font-bold text-accent">自动水印</span>
        </div>
        <div className="flex items-center gap-2">
          {!isProcessing ? (
            <button
              onClick={handleStartProcessing}
              disabled={!watermarkData}
              className="flex items-center gap-2 px-4 py-1.5 bg-accent text-bg font-mono font-bold rounded-lg glow-green hover:bg-accent-dim transition-all disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              <Play size={14} /> 开始合成
            </button>
          ) : (
            <button
              onClick={handleStopProcessing}
              className="flex items-center gap-2 px-4 py-1.5 bg-warn text-bg font-mono font-bold rounded-lg transition-all text-sm"
            >
              <Square size={14} /> 停止
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        <div className="w-80 bg-card border-r border-border p-4 overflow-y-auto flex flex-col gap-4">
          <div>
            <label className="block text-sm font-mono text-text-secondary mb-2">帧范围</label>
            <div className="flex gap-2">
              <div className="flex-1">
                <span className="text-xs text-text-secondary font-mono">起始</span>
                <input
                  type="number"
                  min={0}
                  max={endFrame}
                  value={startFrame}
                  onChange={e => setStartFrame(Math.max(0, Math.min(endFrame, parseInt(e.target.value) || 0)))}
                  disabled={isProcessing}
                  className="w-full mt-1 px-3 py-1.5 bg-bg border border-border rounded-lg font-mono text-sm text-text-primary focus:outline-none focus:border-accent disabled:opacity-50"
                />
              </div>
              <div className="flex-1">
                <span className="text-xs text-text-secondary font-mono">结束</span>
                <input
                  type="number"
                  min={startFrame}
                  max={videoInfo.totalFrames - 1}
                  value={endFrame}
                  onChange={e => setEndFrame(Math.max(startFrame, Math.min(videoInfo.totalFrames - 1, parseInt(e.target.value) || 0)))}
                  disabled={isProcessing}
                  className="w-full mt-1 px-3 py-1.5 bg-bg border border-border rounded-lg font-mono text-sm text-text-primary focus:outline-none focus:border-accent disabled:opacity-50"
                />
              </div>
            </div>
            <p className="mt-1 text-xs text-text-secondary font-mono">共 {endFrame - startFrame + 1} 帧</p>
          </div>

          <div>
            <label className="block text-sm font-mono text-text-secondary mb-2">水印图片 (PNG)</label>
            <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-accent/50 transition-colors bg-bg">
              {watermarkFile ? (
                <div className="flex flex-col items-center gap-1">
                  <Image size={24} className="text-accent" />
                  <span className="text-xs font-mono text-text-primary">{watermarkFile.name}</span>
                  <span className="text-[10px] font-mono text-text-secondary">{watermarkData?.width} × {watermarkData?.height}</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1">
                  <Upload size={20} className="text-text-secondary" />
                  <span className="text-xs font-mono text-text-secondary">点击上传 PNG</span>
                </div>
              )}
              <input
                type="file"
                accept="image/png"
                onChange={handleWatermarkUpload}
                disabled={isProcessing}
                className="hidden"
              />
            </label>
          </div>

          <div>
            <label className="block text-sm font-mono text-text-secondary mb-2 flex items-center gap-1">
              <MapPin size={12} /> 水印位置
            </label>
            <div className="grid grid-cols-3 gap-1">
              {POSITION_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setPosition(opt.value)}
                  disabled={isProcessing}
                  className={`px-2 py-1.5 text-xs font-mono rounded border transition-all ${
                    position === opt.value
                      ? 'bg-accent text-bg border-accent'
                      : 'bg-bg text-text-secondary border-border hover:border-accent/50'
                  } disabled:opacity-50`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-mono text-text-secondary mb-2 flex items-center gap-1">
              <Droplets size={12} /> 基础透明度
            </label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0.05}
                max={0.5}
                step={0.05}
                value={baseOpacity}
                onChange={e => setBaseOpacity(parseFloat(e.target.value))}
                disabled={isProcessing}
                className="flex-1 accent-accent"
              />
              <span className="text-xs font-mono text-accent w-10 text-right">{(baseOpacity * 100).toFixed(0)}%</span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={adaptiveEnabled}
                onChange={e => setAdaptiveEnabled(e.target.checked)}
                disabled={isProcessing}
                className="w-4 h-4 accent-accent"
              />
              <span className="text-sm font-mono text-text-secondary">亮度自适应</span>
            </label>
            <Eye size={14} className="text-text-secondary" />
          </div>

          <div>
            <label className="block text-sm font-mono text-text-secondary mb-2">预览帧</label>
            <div className="flex gap-2">
              <input
                type="number"
                min={startFrame}
                max={endFrame}
                value={previewFrameIndex}
                onChange={e => {
                  const v = parseInt(e.target.value);
                  if (!isNaN(v)) {
                    const clamped = Math.max(startFrame, Math.min(endFrame, v));
                    setPreviewFrameIndex(clamped);
                  }
                }}
                disabled={isProcessing}
                className="flex-1 px-3 py-1.5 bg-bg border border-border rounded-lg font-mono text-sm text-text-primary focus:outline-none focus:border-accent disabled:opacity-50"
              />
            </div>
            {results.get(previewFrameIndex) && (
              <div className="mt-2 p-2 bg-bg rounded-lg border border-border">
                <p className="text-[10px] font-mono text-text-secondary">
                  亮度: {results.get(previewFrameIndex)!.avgLuminance.toFixed(1)}
                </p>
                <p className="text-[10px] font-mono text-text-secondary">
                  实际透明度: {(results.get(previewFrameIndex)!.adjustedOpacity * 100).toFixed(1)}%
                </p>
              </div>
            )}
          </div>

          {progress.total > 0 && (
            <div className="mt-auto pt-4 border-t border-border">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-mono text-text-secondary">{getStageLabel(progress.stage)}</span>
                <span className="text-xs font-mono text-accent">{progress.current} / {progress.total}</span>
              </div>
              <div className="w-full h-2 bg-bg rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-300 glow-green"
                  style={{ width: `${(progress.current / progress.total) * 100}%` }}
                />
              </div>
              <p className="mt-1 text-[10px] font-mono text-text-secondary">帧 #{progress.currentFrame}</p>
            </div>
          )}
        </div>

        <div className="flex-1 bg-bg flex items-center justify-center overflow-hidden">
          {previewCanvasRef.current ? (
            <canvas
              ref={previewCanvasRef}
              className="max-w-full max-h-full object-contain"
              style={{ imageRendering: 'pixelated' }}
            />
          ) : (
            <p className="text-text-secondary font-mono text-sm">加载中...</p>
          )}
        </div>
      </div>
    </div>
  );
}
