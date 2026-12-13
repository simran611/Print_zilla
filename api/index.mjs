import { buildApp } from '../backend/dist/app.js';
import { loadEnv } from '../backend/dist/config/env.js';
import { ensureCatalogDefaults } from '../backend/dist/db/ensureCatalogDefaults.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

let appPromise = null;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const env = loadEnv();
      const { app, prisma } = await buildApp({ env, logger: false });
      await ensureCatalogDefaults(prisma).catch(() => null);
      await app.ready();
      return app;
    })().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req, res) {
  try {
    const app = await getApp();
    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      res.once('finish', done);
      res.once('close', done);
      app.server.emit('request', req, res);
    });
  } catch (err) {
    console.error('Vercel API handler error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
    }
    res.end(
      JSON.stringify({
        error: {
          code: 'SERVERLESS_INIT_ERROR',
          message: err instanceof Error ? err.message : 'Backend failed to initialize',
        },
      })
    );
  }
}
