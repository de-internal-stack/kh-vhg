import { z } from 'zod';

const bool = (d: string) => z.string().default(d).transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.string().default('info'),
  DATABASE_URL: z.string().min(1),
  APP_ORIGIN: z.string().default('http://localhost:5173'),
  /** Extra allowed origins (comma-separated), e.g. a temporary tunnel URL. */
  APP_EXTRA_ORIGINS: z.string().default(''),
  /** Idle timeout: a session unused for this long expires (must exceed OFFLINE_SESSION_DAYS). */
  SESSION_DAYS: z.coerce.number().positive().default(30),
  /** Absolute session lifetime from login, whatever the activity (VULN-16). */
  SESSION_MAX_DAYS: z.coerce.number().positive().default(90),
  OFFLINE_SESSION_DAYS: z.coerce.number().positive().default(7),
  STORAGE_DRIVER: z.enum(['s3', 'fs']).default('fs'),
  FS_STORAGE_DIR: z.string().default('./storage'),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('vhgqc-attachments'),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: bool('true'),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(25),
  /** Per-user upload quota over a rolling 24 h window (pentest PT-14). */
  UPLOAD_DAILY_MB: z.coerce.number().positive().default(2048),
  MAX_IMAGE_PIXELS: z.coerce.number().positive().default(50_000_000),
  THUMB_MAX_EDGE: z.coerce.number().int().positive().default(360),
  /**
   * Addresses of reverse proxies whose X-Forwarded-For is trusted (VULN-22): comma-separated IPs/CIDRs or
   * proxy-addr presets (loopback, linklocal, uniquelocal). Default 'loopback' (dev server / tests).
   * Docker: the fixed subnet of the 'edge' network (EDGE_SUBNET), so only Caddy can set the client IP.
   * Never trust whole private ranges when users connect from a LAN — they could spoof their IP.
   * 'false' = no proxy. (Hop counts are refused by Fastify 5: they cannot validate the peer.)
   */
  TRUST_PROXY: z.string().default('loopback').transform((v): boolean | string => (v === 'false' ? false : v === 'true' ? true : v)),
  LOGIN_RATE_MAX: z.coerce.number().int().positive().default(10),
  COOKIE_SECURE: bool('true'),
  /** Base64 32-byte key encrypting TOTP secrets at rest (openssl rand -base64 32). Empty = 2FA unavailable. */
  MFA_KEY: z.string().default(''),
  /** Roles that must use two-factor authentication (comma-separated, e.g. 'admin' or 'admin,lead'). */
  MFA_REQUIRED_ROLES: z.string().default('').transform((v) => v.split(',').map((x) => x.trim()).filter(Boolean)),
  /** Serve Swagger UI at /api/docs in production (default off; always on in dev/test). */
  API_DOCS: bool('false'),
  // Shared secret for the Base Service PO webhook (≥ 24 chars). Empty = webhook disabled.
  BASE_WEBHOOK_SECRET: z.string().default('').refine((s) => s === '' || s.length >= 24, 'BASE_WEBHOOK_SECRET must be empty (disabled) or at least 24 characters'),
  /** true = only HMAC-signed deliveries are accepted (set once Base Service signs requests). */
  BASE_WEBHOOK_REQUIRE_SIGNATURE: bool('false'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new Error('Invalid configuration: ' + parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  }
  const c = parsed.data;
  if (c.STORAGE_DRIVER === 's3' && (!c.S3_ACCESS_KEY || !c.S3_SECRET_KEY)) {
    throw new Error('STORAGE_DRIVER=s3 requires S3_ACCESS_KEY and S3_SECRET_KEY');
  }
  return c;
}
