export function yuv420ToRgba(yuv: Uint8Array, width: number, height: number): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  const ySize = width * height;
  const uvSize = (width >> 1) * (height >> 1);
  const yData = yuv.subarray(0, ySize);
  const uData = yuv.subarray(ySize, ySize + uvSize);
  const vData = yuv.subarray(ySize + uvSize, ySize + uvSize * 2);

  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const yIndex = row * width + col;
      const uvRow = row >> 1;
      const uvCol = col >> 1;
      const uvIndex = uvRow * (width >> 1) + uvCol;

      const y = yData[yIndex];
      const u = uData[uvIndex] - 128;
      const v = vData[uvIndex] - 128;

      let r = y + 1.402 * v;
      let g = y - 0.344136 * u - 0.714136 * v;
      let b = y + 1.772 * u;

      r = Math.max(0, Math.min(255, Math.round(r)));
      g = Math.max(0, Math.min(255, Math.round(g)));
      b = Math.max(0, Math.min(255, Math.round(b)));

      const rgbaIndex = yIndex * 4;
      rgba[rgbaIndex] = r;
      rgba[rgbaIndex + 1] = g;
      rgba[rgbaIndex + 2] = b;
      rgba[rgbaIndex + 3] = 255;
    }
  }
  return rgba;
}

export function rgbaToYuv420(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const ySize = width * height;
  const uvSize = (width >> 1) * (height >> 1);
  const yuv = new Uint8Array(ySize + uvSize * 2);
  const yData = yuv.subarray(0, ySize);
  const uData = yuv.subarray(ySize, ySize + uvSize);
  const vData = yuv.subarray(ySize + uvSize, ySize + uvSize * 2);

  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const rgbaIndex = (row * width + col) * 4;
      const r = rgba[rgbaIndex];
      const g = rgba[rgbaIndex + 1];
      const b = rgba[rgbaIndex + 2];

      const yIndex = row * width + col;
      yData[yIndex] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);

      if (row % 2 === 0 && col % 2 === 0) {
        const uvRow = row >> 1;
        const uvCol = col >> 1;
        const uvIndex = uvRow * (width >> 1) + uvCol;
        uData[uvIndex] = Math.round(-0.168736 * r - 0.331264 * g + 0.5 * b + 128);
        vData[uvIndex] = Math.round(0.5 * r - 0.418688 * g - 0.081312 * b + 128);
      }
    }
  }
  return yuv;
}

export function yuvFrameToImageData(yuv: Uint8Array, width: number, height: number): ImageData {
  const rgba = yuv420ToRgba(yuv, width, height);
  return new ImageData(new Uint8ClampedArray(rgba.buffer), width, height);
}
