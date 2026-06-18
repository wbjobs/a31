import { compressYuv, decompressYuv } from './compression';

function testCompression() {
  const sizes = [100, 1000, 10000, 65536];
  
  for (const size of sizes) {
    const testData = new Uint8Array(size);
    for (let i = 0; i < testData.length; i++) {
      testData[i] = i % 256;
    }
    
    const compressed = compressYuv(testData);
    const decompressed = decompressYuv(compressed);
    
    let match = true;
    let firstMismatch = -1;
    for (let i = 0; i < Math.min(testData.length, decompressed.length); i++) {
      if (testData[i] !== decompressed[i]) {
        match = false;
        firstMismatch = i;
        break;
      }
    }
    
    console.log(`Size ${size}: orig=${testData.length}, comp=${compressed.length}, decomp=${decompressed.length}, match=${match}${firstMismatch >= 0 ? ` (first mismatch at ${firstMismatch})` : ''}`);
  }
  
  const tinyData = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const tinyComp = compressYuv(tinyData);
  const tinyDecomp = decompressYuv(tinyComp);
  console.log(`\nTiny test (20 bytes repeating):`);
  console.log(`  Original: [${Array.from(tinyData).join(',')}]`);
  console.log(`  Compressed: ${tinyComp.length} bytes`);
  console.log(`  Decompressed: [${Array.from(tinyDecomp).join(',')}]`);
  console.log(`  Match: ${tinyData.length === tinyDecomp.length && Array.from(tinyData).every((v, i) => v === tinyDecomp[i])}`);
}

testCompression();

