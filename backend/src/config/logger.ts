import type { FastifyServerOptions } from 'fastify';
import type { AppEnv } from './env.js';

export function buildLoggerConfig(
  env: AppEnv,
  enabled = true
): FastifyServerOptions['logger'] {
  if (!enabled) {
    return false;
  }

  return {
    level: env.LOG_LEVEL,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        '*.password',
        '*.passwordHash',
        '*.apiKey',
      ],
      censor: '[REDACTED]',
    },
  };
}
