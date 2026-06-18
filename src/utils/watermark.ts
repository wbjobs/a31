import { yuv420ToRgba, rgbaToYuv420 } from './yuv';

export async function loadWatermarkImage(file: File): Promise<{
  imageData: ImageData;
  width: number;
  height: number;
  buffer: ArrayBuffer;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Failed to get canvas context'));
        return;
      }
      
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, img.width, img.height);
      const buffer = new Uint8Array(imageData.data).buffer;
      
      URL.revokeObjectURL(url);
      
      resolve({
        imageData,
        width: img.width,
        height: img.height,
        buffer,
      });
    };
    
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image'));
    };
    
    img.src = url;
  });
}

export function calculateAdaptiveOpacity(avgLuminance: number, baseOpacity: number): number {
  const normalizedLum = avgLuminance / 255;
  const contrastFactor = 0.6;
  const brightnessFactor = Math.abs(normalizedLum - 0.5) * 2;
  const adaptiveFactor = 0.3 + brightnessFactor * contrastFactor;
  return Math.max(0.05, Math.min(0.5, baseOpacity * adaptiveFactor));
}

export function getWatermarkPosition(
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center',
  frameWidth: number,
  frameHeight: number,
  watermarkWidth: number,
  watermarkHeight: number,
  margin: number = 20
): { x: number; y: number } {
  switch (position) {
    case 'top-left':
      return { x: margin, y: margin };
    case 'top-right':
      return { x: frameWidth - watermarkWidth - margin, y: margin };
    case 'bottom-left':
      return { x: margin, y: frameHeight - watermarkHeight - margin };
    case 'bottom-right':
      return { x: frameWidth - watermarkWidth - margin, y: frameHeight - watermarkHeight - margin };
    case 'center':
      return {
        x: Math.floor((frameWidth - watermarkWidth) / 2),
        y: Math.floor((frameHeight - watermarkHeight) / 2),
      };
  }
}

export function applyWatermarkToFrame(
  frameYuv: Uint8Array,
  frameWidth: number,
  frameHeight: number,
  watermarkRgba: Uint8ClampedArray,
  watermarkWidth: number,
  watermarkHeight: number,
  position: { x: number; y: number },
  opacity: number
): Uint8Array {
  const frameRgba = yuv420ToRgba(frameYuv, frameWidth, frameHeight);
  const resultRgba = new Uint8Array(frameRgba);

  const startX = Math.max(0, position.x);
  const startY = Math.max(0, position.y);
  const endX = Math.min(frameWidth, position.x + watermarkWidth);
  const endY = Math.min(frameHeight, position.y + watermarkHeight);

  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      const wmX = x - position.x;
      const wmY = y - position.y;

      if (wmX < 0 || wmX >= watermarkWidth || wmY < 0 || wmY >= watermarkHeight) {
        continue;
      }

      const frameIdx = (y * frameWidth + x) * 4;
      const wmIdx = (wmY * watermarkWidth + wmX) * 4;

      const wmAlpha = watermarkRgba[wmIdx + 3] / 255;
      if (wmAlpha === 0) continue;

      const finalAlpha = wmAlpha * opacity;

      const frameR = frameRgba[frameIdx];
      const frameG = frameRgba[frameIdx + 1];
      const frameB = frameRgba[frameIdx + 2];

      const wmR = watermarkRgba[wmIdx];
      const wmG = watermarkRgba[wmIdx + 1];
      const wmB = watermarkRgba[wmIdx + 2];

      resultRgba[frameIdx] = Math.round(frameR * (1 - finalAlpha) + wmR * finalAlpha);
      resultRgba[frameIdx + 1] = Math.round(frameG * (1 - finalAlpha) + wmG * finalAlpha);
      resultRgba[frameIdx + 2] = Math.round(frameB * (1 - finalAlpha) + wmB * finalAlpha);
      resultRgba[frameIdx + 3] = 255;
    }
  }

  return rgbaToYuv420(resultRgba, frameWidth, frameHeight);
}
