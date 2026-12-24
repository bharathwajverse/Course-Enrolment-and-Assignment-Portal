const { createApp } = require('./app');
const { databaseConfig } = require('./config');
const { openStore } = require('./stores');

async function main() {
  const config = await databaseConfig();
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const store = await openStore(config);
  try {
    const app = createApp({ store, dataDir: config.dataDir, jwtSecret: process.env.JWT_SECRET });
    const server = app.listen(port, () => console.log('Course portal listening on port ' + port + ' (' + config.driver + ')'));
    server.on('error', async () => {
      console.error('Unable to listen on configured port.');
      await store.close();
      process.exitCode = 1;
    });
    const stop = () => server.close(async () => { await store.close(); });
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  } catch (error) {
    await store.close();
    throw error;
  }
}
main().catch(() => { console.error('Portal startup failed. Check database access, PORT and JWT_SECRET.'); process.exitCode = 1; });
