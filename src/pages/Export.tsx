import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Shield, Loader2, CheckCircle, FileVideo } from 'lucide-react';
import { useStore } from '@/store';
import { getAllFrames } from '@/utils/db';
import { yuvFrameToImageData, rgbaToYuv420 } from '@/utils/yuv';
import { encodeFramesToVideo } from '@/utils/ffmpeg';
import type { FingerprintResult } from '@/types';

export default function ExportPage() {
  const navigate = useNavigate();
  const { videoInfo, doodles, encodeProgress, setEncodeProgress } = useStore();
  const [newVideoBlob, setNewVideoBlob] = useState<Blob | null>(null);
  const [isEncoding, setIsEncoding] = useState(false);
  const [fingerprintResult, setFingerprintResult] = useState<FingerprintResult | null>(null);
  const [isComputingFingerprint, setIsComputingFingerprint] = useState(false);

  const doodleFrameIndices = Array.from(doodles.keys());

  const handleEncode = useCallback(async () => {
    if (!videoInfo) return;

    setIsEncoding(true);
    setEncodeProgress({ current: 0, total: 0, isEncoding: true, stage: 'render' });

    try {
      const allFrames = await getAllFrames(videoInfo.id);
      allFrames.sort((a, b) => a.frameIndex - b.frameIndex);

      const processedFrames: Array<{ yuvData: Uint8Array; width: number; height: number }> = [];

      for (let i = 0; i < allFrames.length; i++) {
        const frame = allFrames[i];
        setEncodeProgress({ current: i + 1, total: allFrames.length, isEncoding: true, stage: 'render' });

        const doodle = doodles.get(frame.frameIndex);

        if (doodle && doodle.strokes.length > 0) {
          const canvas = document.createElement('canvas');
          canvas.width = frame.width;
          canvas.height = frame.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          const yuv = new Uint8Array(frame.yuvData);
          const imageData = yuvFrameToImageData(yuv, frame.width, frame.height);
          ctx.putImageData(imageData, 0, 0);

          for (const stroke of doodle.strokes) {
            if (stroke.points.length < 2) continue;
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
            for (let j = 1; j < stroke.points.length; j++) {
              ctx.lineTo(stroke.points[j].x, stroke.points[j].y);
            }
            ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
          }

          const modifiedImageData = ctx.getImageData(0, 0, frame.width, frame.height);
          const yuvData = rgbaToYuv420(new Uint8Array(modifiedImageData.data), frame.width, frame.height);
          processedFrames.push({ yuvData, width: frame.width, height: frame.height });
        } else {
          processedFrames.push({ yuvData: new Uint8Array(frame.yuvData), width: frame.width, height: frame.height });
        }
      }

      const blob = await encodeFramesToVideo(
        processedFrames,
        videoInfo.fps || 25,
        (progress) => setEncodeProgress(progress)
      );

      setNewVideoBlob(blob);
    } catch (e) {
      console.error('Encoding error:', e);
    }

    setIsEncoding(false);
  }, [videoInfo, doodles, setEncodeProgress]);

  const handleDownload = () => {
    if (!newVideoBlob || !videoInfo) return;
    const url = URL.createObjectURL(newVideoBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `modified_${videoInfo.name}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleComputeFingerprint = async () => {
    if (!videoInfo || !newVideoBlob) return;

    setIsComputingFingerprint(true);

    try {
      const formData = new FormData();
      formData.append('originalVideo', videoInfo.originalBlob, videoInfo.name);
      formData.append('modifiedVideo', newVideoBlob, `modified_${videoInfo.name}`);

      const res = await fetch('/api/fingerprint', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (data.success) {
        setFingerprintResult(data.data);
      }
    } catch (e) {
      console.error('Fingerprint error:', e);
    }

    setIsComputingFingerprint(false);
  };

  if (!videoInfo) {
    return (
      <div className="max-w-4xl mx-auto text-center py-20">
        <FileVideo size={48} className="mx-auto mb-4 text-text-secondary" />
        <p className="text-text-secondary font-mono">请先上传并解码视频</p>
        <button onClick={() => navigate('/')} className="mt-4 px-6 py-2 bg-card text-accent font-mono rounded-lg border border-accent/30 hover:bg-accent/10 transition-all">
          前往上传
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-mono font-bold text-text-primary mb-2">导出对比</h1>
      <div className="w-24 h-0.5 bg-accent mb-8" />

      {doodleFrameIndices.length === 0 && !newVideoBlob && (
        <div className="bg-card rounded-xl p-8 border border-border text-center">
          <p className="text-text-secondary font-mono mb-4">尚未对任何帧进行涂鸦</p>
          <button onClick={() => navigate('/frames')} className="px-6 py-2 bg-card text-accent font-mono rounded-lg border border-accent/30 hover:bg-accent/10 transition-all">
            前往涂鸦
          </button>
        </div>
      )}

      {doodleFrameIndices.length > 0 && !newVideoBlob && !isEncoding && (
        <div className="bg-card rounded-xl p-6 border border-border">
          <p className="font-mono text-text-primary mb-2">已涂鸦 <span className="text-warn">{doodleFrameIndices.length}</span> 帧：</p>
          <div className="flex flex-wrap gap-2 mb-6">
            {doodleFrameIndices.map(idx => (
              <span key={idx} className="px-2 py-0.5 bg-warn/20 text-warn font-mono text-xs rounded">帧 #{idx}</span>
            ))}
          </div>
          <button
            onClick={handleEncode}
            className="px-8 py-3 bg-accent text-bg font-mono font-bold rounded-lg glow-green hover:bg-accent-dim transition-all glow-green-hover"
          >
            开始重编码
          </button>
        </div>
      )}

      {isEncoding && (
        <div className="bg-card rounded-xl p-6 border border-border">
          <div className="flex items-center gap-6 mb-6">
            {(['render', 'encode', 'concat'] as const).map((stage, i) => (
              <div key={stage} className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-xs font-bold ${
                  encodeProgress.stage === stage ? 'bg-accent text-bg glow-green' :
                  i < ['render', 'encode', 'concat'].indexOf(encodeProgress.stage) ? 'bg-accent/30 text-accent' :
                  'bg-bg text-text-secondary border border-border'
                }`}>
                  {i < ['render', 'encode', 'concat'].indexOf(encodeProgress.stage) ? '✓' : i + 1}
                </div>
                <span className={`font-mono text-sm ${
                  encodeProgress.stage === stage ? 'text-accent' : 'text-text-secondary'
                }`}>
                  {stage === 'render' ? '渲染涂鸦帧' : stage === 'encode' ? 'H.265编码' : '视频拼接'}
                </span>
              </div>
            ))}
          </div>
          <div className="w-full h-3 bg-bg rounded-full overflow-hidden">
            <div
              className="h-full progress-glow rounded-full transition-all duration-300"
              style={{ width: `${encodeProgress.total > 0 ? (encodeProgress.current / encodeProgress.total) * 100 : 0}%` }}
            />
          </div>
          <p className="font-mono text-sm text-text-secondary mt-2">
            {encodeProgress.stage === 'render' ? `渲染: ${encodeProgress.current}/${encodeProgress.total} 帧` :
             encodeProgress.stage === 'encode' ? '正在编码 H.265 ...' : '正在拼接视频 ...'}
          </p>
        </div>
      )}

      {newVideoBlob && (
        <>
          <div className="bg-card rounded-xl p-6 border border-accent/30 mb-6 animate-slide-in">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle size={24} className="text-accent" />
              <span className="font-mono text-lg text-accent text-glow-green">编码完成</span>
            </div>
            <div className="grid grid-cols-2 gap-4 font-mono text-sm mb-6">
              <div className="bg-bg rounded-lg p-3 border border-border">
                <span className="text-text-secondary">原始文件</span>
                <p className="text-text-primary">{(videoInfo.size / (1024 * 1024)).toFixed(2)} MB</p>
              </div>
              <div className="bg-bg rounded-lg p-3 border border-border">
                <span className="text-text-secondary">新文件</span>
                <p className="text-accent">{(newVideoBlob.size / (1024 * 1024)).toFixed(2)} MB</p>
              </div>
            </div>
            <button
              onClick={handleDownload}
              className="flex items-center gap-2 px-8 py-3 bg-accent text-bg font-mono font-bold rounded-lg glow-green hover:bg-accent-dim transition-all glow-green-hover"
            >
              <Download size={18} /> 下载新视频
            </button>
          </div>

          <div className="bg-card rounded-xl p-6 border border-border">
            <div className="flex items-center gap-3 mb-4">
              <Shield size={20} className="text-accent" />
              <span className="font-mono font-bold text-text-primary">视频指纹对比</span>
            </div>

            {!fingerprintResult && !isComputingFingerprint && (
              <button
                onClick={handleComputeFingerprint}
                className="px-6 py-2 bg-card text-accent font-mono rounded-lg border border-accent/30 hover:bg-accent/10 transition-all"
              >
                计算指纹
              </button>
            )}

            {isComputingFingerprint && (
              <div className="flex items-center gap-3 text-accent">
                <Loader2 size={20} className="animate-spin" />
                <span className="font-mono">正在计算视频指纹...</span>
              </div>
            )}

            {fingerprintResult && (
              <div className="space-y-4 animate-slide-in">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-bg rounded-lg p-4 border border-border">
                    <span className="font-mono text-xs text-text-secondary block mb-2">原始视频 SHA-256</span>
                    <p className="font-mono text-xs text-accent break-all">{fingerprintResult.original.fileHash}</p>
                  </div>
                  <div className="bg-bg rounded-lg p-4 border border-border">
                    <span className="font-mono text-xs text-text-secondary block mb-2">修改视频 SHA-256</span>
                    <p className="font-mono text-xs text-warn break-all">{fingerprintResult.modified.fileHash}</p>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-sm text-text-secondary">帧匹配率</span>
                    <span className="font-mono text-sm text-accent">{fingerprintResult.matchPercentage.toFixed(1)}%</span>
                  </div>
                  <div className="w-full h-2 bg-bg rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent rounded-full transition-all"
                      style={{ width: `${fingerprintResult.matchPercentage}%` }}
                    />
                  </div>
                </div>

                {fingerprintResult.diffFrames.length > 0 && (
                  <div>
                    <span className="font-mono text-sm text-warn block mb-2">差异帧 ({fingerprintResult.diffFrames.length})</span>
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                      {fingerprintResult.diffFrames.map(idx => (
                        <span key={idx} className="px-1.5 py-0.5 bg-warn/20 text-warn font-mono text-[10px] rounded">#{idx}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
