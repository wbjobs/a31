import { openDB, type IDBPDatabase } from 'idb';
import type { VideoFileInfo, VideoFrame, DoodleData } from '@/types';

const DB_NAME = 'framevandal';
const DB_VERSION = 1;

async function getDB(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('videoFiles')) {
        db.createObjectStore('videoFiles', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('videoFrames')) {
        const frameStore = db.createObjectStore('videoFrames', { keyPath: 'id' });
        frameStore.createIndex('videoId', 'videoId');
        frameStore.createIndex('frameIndex', 'frameIndex');
      }
      if (!db.objectStoreNames.contains('doodleData')) {
        const doodleStore = db.createObjectStore('doodleData', { keyPath: 'id' });
        doodleStore.createIndex('frameIndex', 'frameIndex');
      }
    },
  });
}

export async function saveVideoFile(info: VideoFileInfo): Promise<void> {
  const db = await getDB();
  await db.put('videoFiles', info);
}

export async function getVideoFile(id: string): Promise<VideoFileInfo | undefined> {
  const db = await getDB();
  return db.get('videoFiles', id);
}

export async function saveFrame(frame: VideoFrame): Promise<void> {
  const db = await getDB();
  await db.put('videoFrames', frame);
}

export async function getFrame(id: string): Promise<VideoFrame | undefined> {
  const db = await getDB();
  return db.get('videoFrames', id);
}

export async function getAllFrames(videoId: string): Promise<VideoFrame[]> {
  const db = await getDB();
  return db.getAllFromIndex('videoFrames', 'videoId', videoId);
}

export async function getFrameByIndex(videoId: string, frameIndex: number): Promise<VideoFrame | undefined> {
  const db = await getDB();
  const allFrames = await db.getAllFromIndex('videoFrames', 'videoId', videoId);
  return allFrames.find(f => f.frameIndex === frameIndex);
}

export async function saveDoodle(doodle: DoodleData): Promise<void> {
  const db = await getDB();
  await db.put('doodleData', doodle);
}

export async function getDoodle(frameIndex: number): Promise<DoodleData | undefined> {
  const db = await getDB();
  const all = await db.getAllFromIndex('doodleData', 'frameIndex', frameIndex);
  return all[0];
}

export async function getAllDoodles(): Promise<DoodleData[]> {
  const db = await getDB();
  return db.getAll('doodleData');
}

export async function deleteDoodle(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('doodleData', id);
}

export async function clearAllData(): Promise<void> {
  const db = await getDB();
  await db.clear('videoFiles');
  await db.clear('videoFrames');
  await db.clear('doodleData');
}
