import { useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, FileVideo, Loader2, CheckCircle, ArrowRight } from 'lucide-react';
import { useStore } from '@/store';
import { getFFmpeg, decodeVideoFast } from '@/utils/ffmpeg';
import { saveVideoFile, saveFrame } from '@/utils/db';
import type { VideoFileInfo } from '@/types';

export default function UploadPage() {
  const navigate = useNavigate();
  const { videoInfo, setVideoInfo, decodeProgress, setDecodeProgress, ffmpegLoaded, setFfmpegLoaded } = useStore();
  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [ffmpegLoading, setFfmpegLoading] = useState(false);
  const [decodeComplete, setDecodeComplete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback((file: File) => {
    if (!file.name.endsWith('.mp4')) return;
    setSelectedFile(file);
    setDecodeComplete(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  }, [handleFileSelect]);

  const handleStartDecode = useCallback(async () => {
    if (!selectedFile) return;

    try {
      setFfmpegLoading(true);
      await getFFmpeg();
      setFfmpegLoaded(true);
      setFfmpegLoading(false);
    } catch (e) {
      setFfmpegLoading(false);
      return;
    }

    const info: VideoFileInfo = {
      id: crypto.randomUUID(),
      name: selectedFile.name,
      size: selectedFile.size,
      duration: 0,
      width: 0,
      height: 0,
      fps: 0,
      codec: 'hevc',
      totalFrames: 0,
      originalBlob: selectedFile,
      fileHash: '',
    };

    await saveVideoFile(info);
    setVideoInfo(info);

    try {
      const generator = decodeVideoFast(
        selectedFile,
        (progress) => setDecodeProgress(progress),
        (videoInfo) => {
          const updated = { ...info, ...videoInfo };
          setVideoInfo(updated);
          saveVideoFile(updated);
        }
      );

      for await (const frame of generator) {
        await saveFrame({
          id: `${info.id}_${frame.frameIndex}`,
          videoId: info.id,
          frameIndex: frame.frameIndex,
          yuvData: frame.yuvData.buffer as ArrayBuffer,
          width: info.width || 1920,
          height: info.height || 1080,
        });
      }

      setDecodeComplete(true);
    } catch (e) {
      console.error('Decode error:', e);
    }
  }, [selectedFile, setVideoInfo, setDecodeProgress, setFfmpegLoaded]);

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-mono font-bold text-text-primary mb-2">
        上传解码
      </h1>
      <div className="w-24 h-0.5 bg-accent mb-8" />

      <div
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all duration-300 ${
          isDragOver ? 'border-accent border-glow-green bg-card/50' : 'border-border hover:border-accent/50'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".mp4"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileSelect(file);
          }}
        />
        <Upload size={48} className="mx-auto mb-4 text-accent" />
        <p className="text-lg text-text-primary mb-2">拖拽 H.265 MP4 文件到此处</p>
        <p className="text-sm text-text-secondary">或点击选择文件</p>
      </div>

      {selectedFile && !decodeComplete && (
        <div className="mt-6 bg-card rounded-xl p-6 border border-border animate-slide-in">
          <div className="flex items-center gap-3 mb-4">
            <FileVideo className="text-accent" size={24} />
            <span className="font-mono text-lg text-text-primary">{selectedFile.name}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 font-mono text-sm">
            <div><span className="text-text-secondary">大小:</span> <span className="text-text-primary">{formatSize(selectedFile.size)}</span></div>
            <div><span className="text-text-secondary">类型:</span> <span className="text-text-primary">H.265/HEVC MP4</span></div>
          </div>
        </div>
      )}

      {ffmpegLoading && (
        <div className="mt-6 flex items-center gap-3 text-accent animate-pulse-glow">
          <Loader2 size={20} className="animate-spin" />
          <span className="font-mono">正在加载 FFmpeg.wasm ...</span>
        </div>
      )}

      {selectedFile && !decodeProgress.isDecoding && !decodeComplete && !ffmpegLoading && (
        <button
          onClick={handleStartDecode}
          className="mt-6 px-8 py-3 bg-accent text-bg font-mono font-bold rounded-lg glow-green hover:bg-accent-dim transition-all duration-200 glow-green-hover"
        >
          开始解码
        </button>
      )}

      {decodeProgress.isDecoding && (
        <div className="mt-6 bg-card rounded-xl p-6 border border-border">
          <div className="flex items-center gap-3 mb-4">
            <Loader2 size={20} className="animate-spin text-accent" />
            <span className="font-mono text-text-primary">正在解码</span>
          </div>
          <div className="w-full h-3 bg-bg rounded-full overflow-hidden mb-3">
            <div
              className="h-full progress-glow rounded-full transition-all duration-300"
              style={{ width: `${decodeProgress.total > 0 ? (decodeProgress.current / decodeProgress.total) * 100 : 0}%` }}
            />
          </div>
          <p className="font-mono text-sm text-text-secondary">
            {decodeProgress.current} / {decodeProgress.total} 帧
          </p>
        </div>
      )}

      {decodeComplete && (
        <div className="mt-6 bg-card rounded-xl p-6 border border-accent/30 animate-slide-in">
          <div className="flex items-center gap-3 mb-4">
            <CheckCircle size={24} className="text-accent" />
            <span className="font-mono text-lg text-accent text-glow-green">解码完成！</span>
          </div>
          <p className="font-mono text-sm text-text-secondary mb-4">
            共 {decodeProgress.total} 帧已存入 IndexedDB
          </p>
          <button
            onClick={() => navigate('/frames')}
            className="flex items-center gap-2 px-6 py-2.5 bg-accent text-bg font-mono font-bold rounded-lg glow-green hover:bg-accent-dim transition-all duration-200 glow-green-hover"
          >
            浏览帧 <ArrowRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
