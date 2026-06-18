const HASH_LOG = 12;
const HASH_SIZE = 1 << HASH_LOG;
const HASH_SHIFT = (HASH_LOG + 24) / 4;
const MIN_MATCH = 4;
const MFLIMIT = 12;

function hash4(data: Uint8Array, pos: number): number {
  const v = (data[pos] | (data[pos + 1] << 8) | (data[pos + 2] << 16) | (data[pos + 3] << 24)) >>> 0;
  return (v * 2654435761) >>> (32 - HASH_LOG);
}

export function compressYuv(input: Uint8Array): Uint8Array {
  const inputSize = input.length;
  if (inputSize < MIN_MATCH) {
    const output = new Uint8Array(4 + inputSize);
    new DataView(output.buffer).setUint32(0, inputSize, true);
    output.set(input, 4);
    return output;
  }

  const maxOutputSize = 4 + inputSize + (inputSize / 255) + 16;
  const output = new Uint8Array(Math.ceil(maxOutputSize));
  const dataView = new DataView(output.buffer);

  dataView.setUint32(0, inputSize, true);
  let outPos = 4;

  const hashTable = new Int32Array(HASH_SIZE);
  hashTable.fill(-1);

  let ip = 0;
  const ipEnd = inputSize;
  const ipLimit = ipEnd - MFLIMIT;

  let anchor = 0;

  if (ipEnd - ip >= MFLIMIT) {
    while (ip < ipLimit) {
      let hash = hash4(input, ip);
      let matchPos = hashTable[hash];
      hashTable[hash] = ip;

      if (matchPos < 0 || matchPos >= ip || input[matchPos] !== input[ip] || input[matchPos + 1] !== input[ip + 1] || input[matchPos + 2] !== input[ip + 2] || input[matchPos + 3] !== input[ip + 3]) {
        ip++;
        continue;
      }

      const literalLength = ip - anchor;
      const offset = ip - matchPos;

      let matchStart = ip;
      let matchEnd = ip;
      let refPos = matchPos;

      matchEnd += 4;
      refPos += 4;

      while (matchEnd < ipLimit && input[matchEnd] === input[refPos]) {
        matchEnd++;
        refPos++;
      }

      const matchLength = matchEnd - matchStart;

      const tokenPos = outPos;
      outPos++;

      let len = literalLength;
      if (len < 15) {
        output[tokenPos] = (len << 4);
      } else {
        output[tokenPos] = (15 << 4);
        len -= 15;
        while (len >= 255) {
          output[outPos++] = 255;
          len -= 255;
        }
        output[outPos++] = len;
      }

      if (literalLength > 0) {
        output.set(input.subarray(anchor, ip), outPos);
        outPos += literalLength;
      }

      dataView.setUint16(outPos, offset, true);
      outPos += 2;

      len = matchLength - MIN_MATCH;
      if (len < 15) {
        output[tokenPos] |= len;
      } else {
        output[tokenPos] |= 15;
        len -= 15;
        while (len >= 255) {
          output[outPos++] = 255;
          len -= 255;
        }
        output[outPos++] = len;
      }

      ip = matchEnd;
      anchor = ip;
    }
  }

  const lastLiteralLength = ipEnd - anchor;
  const tokenPos = outPos;
  outPos++;

  let len = lastLiteralLength;
  if (len < 15) {
    output[tokenPos] = (len << 4);
  } else {
    output[tokenPos] = (15 << 4);
    len -= 15;
    while (len >= 255) {
      output[outPos++] = 255;
      len -= 255;
    }
    output[outPos++] = len;
  }

  if (lastLiteralLength > 0) {
    output.set(input.subarray(anchor, ipEnd), outPos);
    outPos += lastLiteralLength;
  }

  return output.subarray(0, outPos);
}

export function decompressYuv(input: Uint8Array, originalSize?: number): Uint8Array {
  const dataView = new DataView(input.buffer, input.byteOffset);
  
  const decompressedSize = originalSize ?? dataView.getUint32(0, true);
  const output = new Uint8Array(decompressedSize);

  let inPos = 4;
  let outPos = 0;
  const outEnd = decompressedSize;

  while (outPos < outEnd && inPos < input.length) {
    const token = input[inPos++];

    let literalLength = (token >> 4) & 0xf;

    if (literalLength === 15) {
      let len: number;
      do {
        len = input[inPos++];
        literalLength += len;
      } while (len === 255 && inPos < input.length);
    }

    if (literalLength > 0 && outPos + literalLength <= outEnd) {
      output.set(input.subarray(inPos, inPos + literalLength), outPos);
      inPos += literalLength;
      outPos += literalLength;
    }

    if (outPos >= outEnd || inPos + 1 >= input.length) {
      break;
    }

    const offset = dataView.getUint16(inPos, true);
    inPos += 2;

    let matchLength = token & 0xf;

    if (matchLength === 15) {
      let len: number;
      do {
        len = input[inPos++];
        matchLength += len;
      } while (len === 255 && inPos < input.length);
    }

    matchLength += MIN_MATCH;

    const matchStart = outPos - offset;

    if (matchStart >= 0 && outPos + matchLength <= outEnd) {
      if (offset === 1) {
        const val = output[outPos - 1];
        output.fill(val, outPos, outPos + matchLength);
      } else if (offset >= matchLength) {
        output.set(output.subarray(matchStart, matchStart + matchLength), outPos);
      } else {
        for (let i = 0; i < matchLength; i++) {
          output[outPos + i] = output[matchStart + i];
        }
      }
      outPos += matchLength;
    } else {
      break;
    }
  }

  if (originalSize && outPos > originalSize) {
    return output.subarray(0, originalSize);
  }
  if (outPos < outEnd) {
    return output.subarray(0, outPos);
  }
  return output;
}

export function calculateCompressionRatio(original: number, compressed: number): number {
  if (original === 0) return 1;
  return compressed / original;
}
