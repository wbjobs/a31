declare module 'lz4-browser' {
  export function encode(input: Uint8Array): Uint8Array;
  export function decode(input: Uint8Array): Uint8Array;
  export function createEncoderStream(options?: object): TransformStream;
  export function createDecoderStream(): TransformStream;
  export function encodeBlock(source: Uint8Array, target: Uint8Array): number;
  export function decodeBlock(source: Uint8Array, target: Uint8Array): number;
  export function encodeBound(size: number): number;
}
