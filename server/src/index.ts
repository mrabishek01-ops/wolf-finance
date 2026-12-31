import { createApp } from './app';
import { connectDB, disconnectDB } from './db';
import { config } from './config';
async function main() {
  await connectDB();
  const server = createApp().listen(config.port, '0.0.0.0', () =>
    console.log(`[wolf-finance] listening on 0.0.0.0:${config.port} (${config.env})`));
  const shutdown = (signal: string) => {
    console.log(`[wolf-finance] ${signal}, shutting down gracefully`);
    server.close(async () => { await disconnectDB(); process.exit(0); });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
main().catch(e => { console.error('[wolf-finance] failed to start:', e.message); process.exit(1); });
