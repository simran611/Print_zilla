import { buildApp } from '../backend/dist/app.js';
import { loadEnv } from '../backend/dist/config/env.js';
import { ensureCatalogDefaults } from '../backend/dist/db/ensureCatalogDefaults.js';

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

async function readRequestPayload(req) {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD') {
    return undefined;
  }

  if (!req.readableEnded) {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    if (chunks.length > 0) {
      return Buffer.concat(chunks);
    }
  }

  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body) || typeof req.body === 'string') {
      return req.body;
    }
    return JSON.stringify(req.body);
  }

  return undefined;
}

export default async function handler(req, res) {
  try {
    const app = await getApp();
    const payload = await readRequestPayload(req);
    const headers = { ...req.headers };
    delete headers['content-length'];

    const injected = await app.inject({
      method: req.method || 'GET',
      url: req.url || '/',
      headers,
      ...(payload !== undefined ? { payload } : {}),
    });

    for (const [key, value] of Object.entries(injected.headers)) {
      if (value === undefined || key.toLowerCase() === 'transfer-encoding') {
        continue;
      }
      res.setHeader(key, value);
    }

    res.statusCode = injected.statusCode;
    res.end(injected.rawPayload);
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
