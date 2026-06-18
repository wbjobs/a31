import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import os from 'os';

const router = Router();

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 500 * 1024 * 1024 },
});

async function computeFileHash(filePath: string): Promise<string> {
  const data = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function computeFrameHashes(filePath: string): Promise<string[]> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fv-frames-'));

  return new Promise((resolve, reject) => {
    execFile(
      'ffmpeg',
      ['-i', filePath, '-f', 'null', '-'],
      { timeout: 60000 },
      async (error: Error | null, stdout: string, stderr: string) => {
        const frameRegex = /frame=\s*(\d+)/g;
        let lastFrame = 0;
        let match;
        while ((match = frameRegex.exec(stderr)) !== null) {
          lastFrame = parseInt(match[1], 10);
        }

        if (lastFrame === 0) {
          const hash = await computeFileHash(filePath);
          resolve([hash]);
          fs.rm(tmpDir, { recursive: true }).catch(() => {});
          return;
        }

        execFile(
          'ffmpeg',
          ['-i', filePath, '-pix_fmt', 'yuv420p', '-f', 'rawvideo', path.join(tmpDir, 'frames.yuv')],
          { timeout: 120000 },
          async (error2, stdout2, stderr2) => {
            try {
              const stat = await fs.stat(path.join(tmpDir, 'frames.yuv'));
              const data = await fs.readFile(path.join(tmpDir, 'frames.yuv'));

              const infoMatch = stderr.match(/(\d+)x(\d+)/);
              const width = infoMatch ? parseInt(infoMatch[1]) : 1920;
              const height = infoMatch ? parseInt(infoMatch[2]) : 1080;
              const frameSize = width * height * 3 / 2;
              const frameCount = Math.floor(data.length / frameSize);

              const hashes: string[] = [];
              for (let i = 0; i < frameCount; i++) {
                const frameData = data.subarray(i * frameSize, (i + 1) * frameSize);
                const hash = crypto.createHash('sha256').update(frameData).digest('hex');
                hashes.push(hash);
              }

              await fs.rm(tmpDir, { recursive: true }).catch(() => {});
              resolve(hashes);
            } catch (e) {
              await fs.rm(tmpDir, { recursive: true }).catch(() => {});
              resolve([crypto.createHash('sha256').update(await fs.readFile(filePath)).digest('hex')]);
            }
          }
        );
      }
    );
  });
}

router.post('/single', upload.single('video'), async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'No video file provided' });
      return;
    }

    const fileHash = await computeFileHash(req.file.path);

    await fs.unlink(req.file.path).catch(() => {});

    res.json({
      success: true,
      data: {
        fileHash,
        fileSize: req.file.size,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to compute fingerprint' });
  }
});

router.post('/', upload.fields([
  { name: 'originalVideo', maxCount: 1 },
  { name: 'modifiedVideo', maxCount: 1 },
]), async (req: Request, res: Response): Promise<void> => {
  try {
    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;

    if (!files?.originalVideo?.[0] || !files?.modifiedVideo?.[0]) {
      res.status(400).json({ success: false, error: 'Both originalVideo and modifiedVideo are required' });
      return;
    }

    const originalFile = files.originalVideo[0];
    const modifiedFile = files.modifiedVideo[0];

    const [originalFileHash, modifiedFileHash] = await Promise.all([
      computeFileHash(originalFile.path),
      computeFileHash(modifiedFile.path),
    ]);

    let originalFrameHashes: string[] = [originalFileHash];
    let modifiedFrameHashes: string[] = [modifiedFileHash];

    try {
      [originalFrameHashes, modifiedFrameHashes] = await Promise.all([
        computeFrameHashes(originalFile.path),
        computeFrameHashes(modifiedFile.path),
      ]);
    } catch (e) {
      // fallback to file hash only
    }

    const maxFrames = Math.max(originalFrameHashes.length, modifiedFrameHashes.length);
    const minFrames = Math.min(originalFrameHashes.length, modifiedFrameHashes.length);
    const diffFrames: number[] = [];

    for (let i = 0; i < maxFrames; i++) {
      if (i >= minFrames || originalFrameHashes[i] !== modifiedFrameHashes[i]) {
        diffFrames.push(i);
      }
    }

    const matchCount = maxFrames - diffFrames.length;
    const matchPercentage = maxFrames > 0 ? (matchCount / maxFrames) * 100 : 100;
    const matchPercentageStr = matchPercentage.toFixed(6);

    await fs.unlink(originalFile.path).catch(() => {});
    await fs.unlink(modifiedFile.path).catch(() => {});

    res.json({
      success: true,
      data: {
        original: { fileHash: String(originalFileHash), frameHashes: originalFrameHashes.map(String) },
        modified: { fileHash: String(modifiedFileHash), frameHashes: modifiedFrameHashes.map(String) },
        diffFrames: diffFrames.map(Number),
        matchPercentage: Math.round(matchPercentage * 100) / 100,
        matchPercentageStr,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to compute fingerprints' });
  }
});

export default router;
