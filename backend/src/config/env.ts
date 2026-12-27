import 'dotenv/config';
import { z } from 'zod';

export const DEV_DEFAULT_JWT_SECRET = 'print-zilla-dev-jwt-secret-change-in-prod';
export const DEV_DEFAULT_WEBHOOK_SECRET = 'print-zilla-dev-webhook-secret-change-in-prod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().min(1).default('0.0.0.0'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  AUTH_JWT_SECRET: z.string().default(DEV_DEFAULT_JWT_SECRET),
  AUTH_SECRET: z.string().optional().default(''),
  ADMIN_EMAIL: z.string().optional().default(''),
  ADMIN_PASSWORD: z.string().optional().default(''),
  ADMIN_PASSWORD_HASH: z.string().optional().default(''),
  PAYMENT_WEBHOOK_SECRET: z.string().default(DEV_DEFAULT_WEBHOOK_SECRET),
  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),
  REQUIRE_ADMIN_AUTH: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  SMS_PROVIDER: z.enum(['console', 'twilio', 'msg91', 'fast2sms']).default('console'),
  TWILIO_ACCOUNT_SID: z.string().optional().default(''),
  TWILIO_AUTH_TOKEN: z.string().optional().default(''),
  TWILIO_FROM_NUMBER: z.string().optional().default(''),
  FAST2SMS_API_KEY: z.string().optional().default(''),
  MSG91_AUTH_KEY: z.string().optional().default(''),
  MSG91_TEMPLATE_ID: z.string().optional().default(''),
  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().optional().default('Printora <orders@printora.in>'),
  ADMIN_ALERT_WEBHOOK_URL: z.string().optional().default(''),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  VAPID_PUBLIC_KEY: z.string().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().default('mailto:printora.lim@gmail.com'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  FIREBASE_PROJECT_ID: z.string().optional().default(''),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(''),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(''),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional().default(''),
  FIRESTORE_STORAGE_LIMIT_MB: z.coerce.number().int().min(100).max(500000).default(1024),
  NEON_OVERFLOW_THRESHOLD_PCT: z.coerce.number().int().min(50).max(98).default(80),
  FIRESTORE_SAFE_CEILING_PCT: z.coerce.number().int().min(50).max(98).default(90),
  NEON_STORAGE_LIMIT_MB: z.coerce.number().int().min(100).max(500000).default(1024),
  NEON_API_KEY: z.string().optional().default(''),
  NEON_PROJECT_ID: z.string().optional().default(''),
  VERCEL_TOKEN: z.string().optional().default(''),
  VERCEL_PROJECT_ID: z.string().optional().default(''),
  VERCEL_TMP_LIMIT_MB: z.coerce.number().int().min(100).max(10000).default(500),
  GITHUB_REPO: z.string().optional().default('simran611/Print_zilla'),
  GITHUB_TOKEN: z.string().optional().default(''),
  GITHUB_REPO_LIMIT_MB: z.coerce.number().int().min(100).max(10240).default(1024),
  MAKERWORLD_PROVIDER: z
    .enum(['fetchlayer', 'apish', 'sketchfab', 'thingiverse', 'printables', 'custom_site'])
    .default('fetchlayer'),
  CATALOG_PROVIDERS: z.string().default('fetchlayer,printables,sketchfab'),
  FETCHLAYER_API_KEY: z.string().optional().default(''),
  FETCHLAYER_BASE_URL: z.string().url().default('https://api.fetchlayer.dev'),
  SKETCHFAB_API_TOKEN: z.string().optional().default(''),
  THINGIVERSE_API_TOKEN: z.string().optional().default(''),
  PRINTABLES_API_URL: z.string().optional().default(''),
  SYNC_FETCH_DETAILS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  SYNC_BATCH_SIZE: z.coerce.number().int().min(1).max(2000).default(5),
  MAKERWORLD_AUTO_IMAGE_POLICY: z
    .enum(['renders_only', 'strict_manual'])
    .default('renders_only'),
  MAKERWORLD_ALLOW_OWNER_APPROVED_MEDIA: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  MAKERWORLD_AUTO_PUBLISH_ALL: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  ENABLE_RECURRING_SYNC: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  ENABLE_EMBEDDED_WORKER: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  MAKERWORLD_SYNC_CRON: z.string().default('0 */6 * * *'),
});

export type AppEnv = z.infer<typeof envSchema>;

export function getEffectiveAuthSecret(env: Pick<AppEnv, 'AUTH_SECRET' | 'AUTH_JWT_SECRET'>): string {
  const custom = env.AUTH_SECRET?.trim();
  if (custom) return custom;
  return env.AUTH_JWT_SECRET?.trim() || '';
}

export function isInsecureDevSecret(secret?: string): boolean {
  const trimmed = (secret ?? '').trim();
  return (
    !trimmed ||
    trimmed === DEV_DEFAULT_JWT_SECRET ||
    trimmed === DEV_DEFAULT_WEBHOOK_SECRET ||
    trimmed.length < 16
  );
}

export function isProductionRuntime(env: Pick<AppEnv, 'NODE_ENV'>): boolean {
  return env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

/**
 * Admin authentication ALWAYS enforces fail-closed checks in production / Vercel /
 * development unless an automated test suite explicitly passes REQUIRE_ADMIN_AUTH='false'
 * under NODE_ENV='test'.
 */
export function shouldEnforceAdminAuth(env: Pick<AppEnv, 'NODE_ENV' | 'REQUIRE_ADMIN_AUTH'>): boolean {
  if (isProductionRuntime(env)) return true;
  if (env.NODE_ENV === 'test' && env.REQUIRE_ADMIN_AUTH === false) {
    return false;
  }
  return true;
}

export function parseEnv(raw: Record<string, string | undefined>): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}

export function loadEnv(): AppEnv {
  return parseEnv(process.env);
}
