import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb, createPool } from './db.js';
import { createSessionStore } from './session-store.js';

const config = loadConfig();
const pool = createPool(config.database);
const db = createDb(pool);
const sessionStore = createSessionStore(pool);

const server = createApp({ ...config, db, sessionStore }).listen(config.port, (error) => {
  if (error) throw error;
  console.log(`Whetstone listening on port ${config.port}`);
});

// Node runs as the first process in its container, so it must handle the stop signal itself.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => {
      sessionStore.close();
      void db.destroy();
    });
    server.closeAllConnections();
  });
}
