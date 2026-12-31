import mongoose from 'mongoose';
import { config } from './config';
let memory: any = null;
export async function connectDB(): Promise<string> {
  if (mongoose.connection.readyState === 1) return 'connected';
  let uri = config.mongoUri;
  if (!uri) {
    if (config.isProd) throw new Error('MONGODB_URI is required in production');
    console.warn('[db] MONGODB_URI not set — using EPHEMERAL in-memory MongoDB for development only. Data will be lost on restart.');
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memory = await MongoMemoryServer.create();
    uri = memory.getUri('wolf_finance_dev');
  }
  mongoose.set('strictQuery', true);
  for (let attempt = 1; attempt <= 5; attempt++) {
    try { await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 }); console.log('[db] MongoDB connected'); return 'connected'; }
    catch (e: any) {
      console.error(`[db] connect attempt ${attempt} failed:`, e.message);
      if (attempt === 5) throw e;
      await new Promise(r => setTimeout(r, attempt * 2000));
    }
  }
  return 'connected';
}
export async function disconnectDB() {
  await mongoose.disconnect().catch(() => {});
  if (memory) await memory.stop().catch(() => {});
}
export const dbState = () => ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] || 'unknown';
