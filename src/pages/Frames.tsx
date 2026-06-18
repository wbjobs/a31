import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Film, Paintbrush, Download, Loader2, Info } from 'lucide-react';
import { useStore } from '@/store';
import { getAllFrames, getAllDoodles } from '@/utils/db';
import { yuvFrameToImageData } from '@/utils/yuv';
import type { VideoFrame } from '@/types';

export default function FramesPage() {
  const navigate = useNavigate();
  const { videoInfo, selectedFrameIndex, setSelectedFrameIndex, setDoodle } = useStore();
  const [frames, setFrames] = useState<VideoFrame[]>([]);
  const [loading, setLoading] = useState(true);
  const [localDoodles, setLocalDoodles] = useState<Set<number>>(new Set());
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!videoInfo) return;

    async function loadFrames() {
      setLoading(true);
      try {
        const allFrames = await getAllFrames(videoInfo.id);
        allFrames.sort((a, b) => a.frameIndex - b.frameIndex);
        setFrames(allFrames);

        if (allFrames.length > 0 && selectedFrameIndex === null) {
          setSelectedFrameIndex(0);
        }

        const allDoodles = await getAllDoodles();
        const doodleSet = new Set<number>();
        allDoodles.forEach(d => {
          doodleSet.add(d.frameIndex);
          setDoodle(d.frameIndex, d);
        });
        setLocalDoodles(doodleSet);
      } catch (e) {
        console.error('Failed to load frames:', e);
      }
      setLoading(false);
    }

    loadFrames();
  }, [videoInfo]);

  useEffect(() => {
    if (selectedFrameIndex === null || frames.length === 0) return;
    const frame = frames.find(f => f.frameIndex === selectedFrameIndex);
    if (!frame || !previewCanvasRef.current) return;

    const canvas = previewCanvasRef.current;
    canvas.width = frame.width;
    canvas.height = frame.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const yuv = new Uint8Array(frame.yuvData);
    const imageData = yuvFrameToImageData(yuv, frame.width, frame.height);
    ctx.putImageData(imageData, 0, 0);
  }, [selectedFrameIndex, frames]);

  const renderThumbnail = useCallback((canvas: HTMLCanvasElement, frame: VideoFrame) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 160;
    canvas.height = 90;

    const yuv = new Uint8Array(frame.yuvData);
    const imageData = yuvFrameToImageData(yuv, frame.width, frame.height);

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = frame.width;
    tempCanvas.height = frame.height;
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) return;
    tempCtx.putImageData(imageData, 0, 0);

    ctx.drawImage(tempCanvas, 0, 0, 160, 90);
  }, []);

  const selectedFrame = frames.find(f => f.frameIndex === selectedFrameIndex);

  if (!videoInfo) {
    return (
      <div className="max-w-4xl mx-auto text-center py-20">
        <Film size={48} className="mx-auto mb-4 text-text-secondary" />
        <p className="text-text-secondary font-mono">请先上传并解码视频</p>
        <button
          onClick={() => navigate('/')}
          className="mt-4 px-6 py-2 bg-card text-accent font-mono rounded-lg border border-accent/30 hover:bg-accent/10 transition-all"
        >
          前往上传
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-48px)]">
      <div className="mb-4">
        <h1 className="text-3xl font-mono font-bold text-text-primary mb-2">帧浏览器</h1>
        <div className="w-24 h-0.5 bg-accent" />
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 size={32} className="animate-spin text-accent" />
          <span className="ml-3 font-mono text-text-secondary">加载帧数据...</span>
        </div>
      ) : (
        <>
          <div className="flex-1 flex gap-6 min-h-0">
            <div className="flex-1 flex items-center justify-center bg-card rounded-xl border border-border overflow-hidden">
              <canvas
                ref={previewCanvasRef}
                className="max-w-full max-h-full object-contain"
                style={{ imageRendering: 'pixelated' }}
              />
            </div>

            <div className="w-72 bg-card rounded-xl border border-border p-4 flex flex-col">
              <div className="flex items-center gap-2 mb-4">
                <Info size={16} className="text-accent" />
                <span className="font-mono font-bold text-text-primary">帧信息</span>
              </div>

              <div className="space-y-3 font-mono text-sm flex-1">
                <div>
                  <span className="text-text-secondary">帧序号</span>
                  <p className="text-accent text-lg">{selectedFrameIndex ?? '-'}</p>
                </div>
                <div>
                  <span className="text-text-secondary">分辨率</span>
                  <p className="text-text-primary">{selectedFrame ? `${selectedFrame.width}×${selectedFrame.height}` : '-'}</p>
                </div>
                <div>
                  <span className="text-text-secondary">时间戳</span>
                  <p className="text-text-primary">
                    {videoInfo && selectedFrameIndex !== null
                      ? `${(selectedFrameIndex / videoInfo.fps).toFixed(3)}s`
                      : '-'}
                  </p>
                </div>
                <div>
                  <span className="text-text-secondary">涂鸦状态</span>
                  <p className={localDoodles.has(selectedFrameIndex ?? -1) ? 'text-warn' : 'text-text-primary'}>
                    {localDoodles.has(selectedFrameIndex ?? -1) ? '已涂鸦' : '未涂鸦'}
                  </p>
                </div>
              </div>

              <div className="space-y-2 mt-4">
                <button
                  onClick={() => selectedFrameIndex !== null && navigate(`/doodle/${selectedFrameIndex}`)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-accent text-bg font-mono font-bold rounded-lg glow-green hover:bg-accent-dim transition-all glow-green-hover disabled:opacity-40 disabled:cursor-not-allowed"
                  disabled={selectedFrameIndex === null}
                >
                  <Paintbrush size={16} /> 涂鸦此帧
                </button>
                <button
                  onClick={() => navigate('/export')}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-card text-accent font-mono rounded-lg border border-accent/30 hover:bg-accent/10 transition-all"
                >
                  <Download size={16} /> 导出
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 bg-card rounded-xl border border-border p-3">
            <div
              ref={timelineRef}
              className="flex gap-2 overflow-x-auto pb-2"
            >
              {frames.map((frame) => (
                <div
                  key={frame.id}
                  onClick={() => setSelectedFrameIndex(frame.frameIndex)}
                  className={`relative flex-shrink-0 cursor-pointer rounded-lg overflow-hidden border-2 transition-all duration-200 ${
                    selectedFrameIndex === frame.frameIndex
                      ? 'border-accent glow-green'
                      : 'border-transparent hover:border-accent/30'
                  }`}
                >
                  <ThumbnailCanvas frame={frame} onRender={renderThumbnail} />
                  {localDoodles.has(frame.frameIndex) && (
                    <div className="absolute top-1 right-1 w-2.5 h-2.5 bg-warn rounded-full glow-orange" />
                  )}
                  <div className="absolute bottom-0 left-0 right-0 bg-bg/70 text-center">
                    <span className="font-mono text-[10px] text-text-secondary">{frame.frameIndex}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ThumbnailCanvas({ frame, onRender }: { frame: VideoFrame; onRender: (canvas: HTMLCanvasElement, frame: VideoFrame) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (ref.current) onRender(ref.current, frame);
  }, [frame, onRender]);

  return <canvas ref={ref} className="w-40 h-[90px]" />;
}
