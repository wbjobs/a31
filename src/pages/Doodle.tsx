import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, Pen, Eraser, Undo2, Trash2, ChevronRight, ChevronLeft, Copy } from 'lucide-react';
import { useStore } from '@/store';
import { getFrameByIndex, saveDoodle, getDoodle } from '@/utils/db';
import { yuvFrameToImageData } from '@/utils/yuv';
import type { Stroke, DoodleData, VideoFrame } from '@/types';

const PRESET_COLORS = ['#ff0000', '#00ff88', '#0088ff', '#ffff00', '#ff6b35', '#ff00ff', '#ffffff', '#000000'];

export default function DoodlePage() {
  const { frameIndex: frameIndexStr } = useParams<{ frameIndex: string }>();
  const navigate = useNavigate();
  const frameIndex = parseInt(frameIndexStr ?? '0', 10);
  const { videoInfo, setDoodle } = useStore();

  const frameCanvasRef = useRef<HTMLCanvasElement>(null);
  const doodleCanvasRef = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState<VideoFrame | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [currentTool, setCurrentTool] = useState<'pen' | 'eraser'>('pen');
  const [currentColor, setCurrentColor] = useState('#ff0000');
  const [brushSize, setBrushSize] = useState(3);
  const [isDrawing, setIsDrawing] = useState(false);
  const [showJsonPanel, setShowJsonPanel] = useState(true);
  const [currentStroke, setCurrentStroke] = useState<Stroke | null>(null);

  useEffect(() => {
    if (!videoInfo) return;

    async function loadFrame() {
      const f = await getFrameByIndex(videoInfo.id, frameIndex);
      if (f) setFrame(f);

      const existingDoodle = await getDoodle(frameIndex);
      if (existingDoodle) {
        setStrokes(existingDoodle.strokes);
      }
    }
    loadFrame();
  }, [videoInfo, frameIndex]);

  useEffect(() => {
    if (!frame || !frameCanvasRef.current) return;

    const canvas = frameCanvasRef.current;
    canvas.width = frame.width;
    canvas.height = frame.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const yuv = new Uint8Array(frame.yuvData);
    const imageData = yuvFrameToImageData(yuv, frame.width, frame.height);
    ctx.putImageData(imageData, 0, 0);

    if (doodleCanvasRef.current) {
      doodleCanvasRef.current.width = frame.width;
      doodleCanvasRef.current.height = frame.height;
      redrawStrokes();
    }
  }, [frame]);

  const redrawStrokes = useCallback(() => {
    const canvas = doodleCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const stroke of strokes) {
      drawStroke(ctx, stroke);
    }
  }, [strokes]);

  const drawStroke = (ctx: CanvasRenderingContext2D, stroke: Stroke) => {
    if (stroke.points.length < 2) return;

    ctx.beginPath();
    ctx.lineWidth = stroke.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = stroke.color;
    }

    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  };

  const getCanvasPoint = (e: React.MouseEvent): { x: number; y: number } | null => {
    const canvas = doodleCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const point = getCanvasPoint(e);
    if (!point) return;

    setIsDrawing(true);
    const newStroke: Stroke = {
      id: crypto.randomUUID(),
      color: currentColor,
      size: brushSize,
      tool: currentTool,
      points: [point],
    };
    setCurrentStroke(newStroke);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing || !currentStroke) return;
    const point = getCanvasPoint(e);
    if (!point) return;

    const updated = { ...currentStroke, points: [...currentStroke.points, point] };
    setCurrentStroke(updated);

    const ctx = doodleCanvasRef.current?.getContext('2d');
    if (!ctx) return;

    const pts = updated.points;
    if (pts.length >= 2) {
      ctx.beginPath();
      ctx.lineWidth = updated.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (updated.tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = updated.color;
      }
      ctx.moveTo(pts[pts.length - 2].x, pts[pts.length - 2].y);
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing || !currentStroke) return;
    setIsDrawing(false);
    if (currentStroke.points.length >= 2) {
      setStrokes(prev => [...prev, currentStroke]);
    }
    setCurrentStroke(null);
  };

  const handleUndo = () => {
    setStrokes(prev => prev.slice(0, -1));
  };

  const handleClear = () => {
    setStrokes([]);
  };

  const handleSave = async () => {
    if (!frame) return;

    const doodle: DoodleData = {
      id: crypto.randomUUID(),
      frameIndex,
      strokes,
      canvasWidth: frame.width,
      canvasHeight: frame.height,
      createdAt: Date.now(),
    };

    await saveDoodle(doodle);
    setDoodle(frameIndex, doodle);
  };

  const handleCopyJson = () => {
    const data = { frameIndex, strokes, canvasWidth: frame?.width, canvasHeight: frame?.height };
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
  };

  useEffect(() => {
    redrawStrokes();
  }, [strokes, redrawStrokes]);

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
          <span className="font-mono font-bold text-accent">帧 #{frameIndex}</span>
        </div>
        <button
          onClick={handleSave}
          className="flex items-center gap-2 px-4 py-1.5 bg-accent text-bg font-mono font-bold rounded-lg glow-green hover:bg-accent-dim transition-all glow-green-hover text-sm"
        >
          <Save size={14} /> 保存涂鸦
        </button>
      </div>

      <div className="flex flex-1 min-h-0">
        <div className="flex flex-col items-center justify-center bg-card border-r border-border p-2 gap-2">
          <button
            onClick={() => setCurrentTool('pen')}
            className={`p-2 rounded-lg transition-all ${currentTool === 'pen' ? 'bg-accent text-bg glow-green' : 'text-text-secondary hover:text-accent hover:bg-bg'}`}
          >
            <Pen size={18} />
          </button>
          <button
            onClick={() => setCurrentTool('eraser')}
            className={`p-2 rounded-lg transition-all ${currentTool === 'eraser' ? 'bg-accent text-bg glow-green' : 'text-text-secondary hover:text-accent hover:bg-bg'}`}
          >
            <Eraser size={18} />
          </button>
          <div className="w-6 h-px bg-border my-1" />
          <button onClick={handleUndo} className="p-2 rounded-lg text-text-secondary hover:text-accent hover:bg-bg transition-all">
            <Undo2 size={18} />
          </button>
          <button onClick={handleClear} className="p-2 rounded-lg text-text-secondary hover:text-warn hover:bg-bg transition-all">
            <Trash2 size={18} />
          </button>
        </div>

        <div className="flex-1 relative bg-bg flex items-center justify-center overflow-hidden">
          <canvas ref={frameCanvasRef} className="max-w-full max-h-full object-contain absolute" style={{ imageRendering: 'pixelated' }} />
          <canvas
            ref={doodleCanvasRef}
            className="max-w-full max-h-full object-contain absolute cursor-crosshair"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          />
        </div>

        <div className={`bg-card border-l border-border transition-all duration-300 ${showJsonPanel ? 'w-80' : 'w-8'}`}>
          <button
            onClick={() => setShowJsonPanel(!showJsonPanel)}
            className="w-full flex items-center justify-center py-2 border-b border-border text-text-secondary hover:text-accent"
          >
            {showJsonPanel ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
          {showJsonPanel && (
            <div className="p-3 h-full overflow-hidden flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono font-bold text-sm text-accent">涂鸦数据</span>
                <button onClick={handleCopyJson} className="text-text-secondary hover:text-accent">
                  <Copy size={14} />
                </button>
              </div>
              <pre className="flex-1 overflow-auto text-[10px] font-mono text-text-secondary bg-bg rounded-lg p-2 border border-border">
                {JSON.stringify({ frameIndex, strokes, canvasWidth: frame?.width, canvasHeight: frame?.height }, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4 px-4 py-2 bg-card border-t border-border">
        <div className="flex items-center gap-1.5">
          {PRESET_COLORS.map(c => (
            <button
              key={c}
              onClick={() => { setCurrentColor(c); setCurrentTool('pen'); }}
              className={`w-6 h-6 rounded-full border-2 transition-all ${currentColor === c && currentTool === 'pen' ? 'border-accent glow-green scale-110' : 'border-border hover:border-accent/50'}`}
              style={{ backgroundColor: c }}
            />
          ))}
          <input
            type="color"
            value={currentColor}
            onChange={e => { setCurrentColor(e.target.value); setCurrentTool('pen'); }}
            className="w-6 h-6 rounded cursor-pointer bg-transparent border border-border"
          />
        </div>
        <div className="h-6 w-px bg-border" />
        <div className="flex items-center gap-2 font-mono text-xs text-text-secondary">
          <span>粗细</span>
          <input
            type="range"
            min="1"
            max="20"
            value={brushSize}
            onChange={e => setBrushSize(parseInt(e.target.value))}
            className="w-24 accent-accent"
          />
          <span className="text-accent w-4 text-right">{brushSize}</span>
        </div>
      </div>
    </div>
  );
}
