import app from './app.js';
import { closeDb, connectDb } from './config/db.js';

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32) {
    throw new Error('JWT_SECRET must be at least 32 bytes in backend/.env');
  }

  await connectDb();

  const server = app.listen(PORT, () => {
    console.log(
      `LG-4 Course Portal API listening on http://localhost:${PORT} (${process.env.NODE_ENV || 'development'})`
    );
  });

  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 5_000;

  const shutdown = (signal) => {
    console.log(`${signal} received. Closing server...`);
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch(async (err) => {
  console.error('Failed to start server:', err.message);
  await closeDb();
  process.exit(1);
});
