interface CalcLuminanceRequest {
  type: 'calc-luminance';
  yuvData: ArrayBuffer;
  width: number;
  height: number;
  frameIndex: number;
}

interface CalcLuminanceResponse {
  type: 'luminance-result';
  frameIndex: number;
  avgLuminance: number;
}

interface CalcLuminanceError {
  type: 'luminance-error';
  frameIndex: number;
  error: string;
}

type WorkerMessage = CalcLuminanceRequest;
type WorkerResponse = CalcLuminanceResponse | CalcLuminanceError;

self.onmessage = (e: MessageEvent<WorkerMessage>) => {
  const { type } = e.data;

  if (type === 'calc-luminance') {
    try {
      const { yuvData, width, height, frameIndex } = e.data;
      const yuv = new Uint8Array(yuvData);
      const ySize = width * height;
      const yData = yuv.subarray(0, ySize);

      let sum = 0;
      for (let i = 0; i < ySize; i++) {
        sum += yData[i];
      }
      const avgLuminance = sum / ySize;

      const response: CalcLuminanceResponse = {
        type: 'luminance-result',
        frameIndex,
        avgLuminance,
      };
      self.postMessage(response);
    } catch (error) {
      const errResponse: CalcLuminanceError = {
        type: 'luminance-error',
        frameIndex: e.data.frameIndex,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      self.postMessage(errResponse);
    }
  }
};

export {};
