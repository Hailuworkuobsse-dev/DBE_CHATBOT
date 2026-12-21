/**
 * Central runtime configuration and production safety gates.
 * Phase C adds explicit public-pilot readiness controls.
 */

export type AppConfig = {
  nodeEnv: string;
  isProd: boolean;
  port: number;
  corsOrigins: string[];
  jwtSecret: string;
  jwtExpiresIn: string;
  allowPublicRegister: boolean;
  staffOnlyMode: boolean;
  /** Phase C: explicit opt-in to serve anonymous public chat in production */
  publicPilotEnabled: boolean;
  publicPilotAcknowledged: boolean;
  aiProvider: 'mock' | 'openai-compatible';
  allowMockInProd: boolean;
  autoApproveUploads: boolean;
  rateLimitTtlMs: number;
  rateLimitMax: number;
  publicRateLimitMax: number;
  uploadMaxBytes: number;
  allowedUploadMimes: string[];
  maxMessageChars: number;
  redactPiiInLogs: boolean;
  qdrantUrl?: string;
  databaseUrl?: string;
};

const WEAK_SECRETS = new Set([
  '',
  'replace-with-long-random-secret',
  'dev-only-change-me',
  'secret',
  'changeme',
  'jwt-secret',
]);

export function loadAppConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';

  const jwtSecret = process.env.JWT_ACCESS_SECRET || 'dev-only-change-me';
  const aiProvider = (process.env.AI_PROVIDER === 'openai-compatible'
    ? 'openai-compatible'
    : 'mock') as AppConfig['aiProvider'];

  const allowMockInProd = process.env.ALLOW_MOCK_IN_PROD === 'true';
  const allowPublicRegister =
    process.env.ALLOW_PUBLIC_REGISTER === 'true' || (!isProd && process.env.ALLOW_PUBLIC_REGISTER !== 'false');

  const autoApproveUploads = !isProd && process.env.ALLOW_AUTO_APPROVE_UPLOADS === 'true';

  // Phase C: public pilot requires explicit dual flags in production
  const publicPilotEnabled = process.env.PUBLIC_PILOT_ENABLED === 'true';
  const publicPilotAcknowledged = process.env.PUBLIC_PILOT_ACKNOWLEDGED === 'true';

  // Staff-only unless public pilot is fully enabled
  const staffOnlyMode = publicPilotEnabled && publicPilotAcknowledged
    ? process.env.STAFF_ONLY_MODE === 'true'
    : process.env.STAFF_ONLY_MODE === 'true' || isProd || process.env.STAFF_ONLY_MODE !== 'false';

  const config: AppConfig = {
    nodeEnv,
    isProd,
    port: Number(process.env.PORT || 3000),
    corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
    allowPublicRegister: isProd ? process.env.ALLOW_PUBLIC_REGISTER === 'true' : allowPublicRegister,
    staffOnlyMode,
    publicPilotEnabled,
    publicPilotAcknowledged,
    aiProvider,
    allowMockInProd,
    autoApproveUploads,
    rateLimitTtlMs: Number(process.env.RATE_LIMIT_TTL_MS || 60_000),
    rateLimitMax: Number(process.env.RATE_LIMIT_MAX || (isProd ? 60 : 300)),
    publicRateLimitMax: Number(process.env.PUBLIC_RATE_LIMIT_MAX || (isProd ? 20 : 120)),
    uploadMaxBytes: Number(process.env.UPLOAD_MAX_BYTES || 15 * 1024 * 1024),
    allowedUploadMimes: (
      process.env.ALLOWED_UPLOAD_MIMES ||
      [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel',
        'text/csv',
        'text/plain',
      ].join(',')
    )
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    maxMessageChars: Number(process.env.MAX_MESSAGE_CHARS || 4000),
    redactPiiInLogs: process.env.REDACT_PII_IN_LOGS !== 'false',
    qdrantUrl: process.env.QDRANT_URL,
    databaseUrl: process.env.DATABASE_URL,
  };

  assertSafeConfig(config);
  return config;
}

export function assertSafeConfig(config: AppConfig): void {
  if (!config.isProd) return;

  if (WEAK_SECRETS.has(config.jwtSecret) || config.jwtSecret.length < 32) {
    throw new Error(
      '[FATAL] JWT_ACCESS_SECRET is missing, weak, or too short for production (min 32 chars).',
    );
  }

  if (config.aiProvider === 'mock' && !config.allowMockInProd) {
    throw new Error(
      '[FATAL] AI_PROVIDER=mock is not allowed in production. Set AI_PROVIDER=openai-compatible or ALLOW_MOCK_IN_PROD=true (emergency only).',
    );
  }

  if (config.aiProvider === 'openai-compatible') {
    if (!process.env.AI_BASE_URL || !process.env.AI_API_KEY || !process.env.AI_CHAT_MODEL) {
      throw new Error('[FATAL] openai-compatible provider requires AI_BASE_URL, AI_API_KEY, AI_CHAT_MODEL.');
    }
    if (!process.env.AI_EMBEDDING_MODEL) {
      throw new Error('[FATAL] AI_EMBEDDING_MODEL is required for production semantic retrieval.');
    }
    const embeddingDims = Number(process.env.AI_EMBEDDING_DIMS || 1536);
    if (!Number.isInteger(embeddingDims) || embeddingDims <= 0) {
      throw new Error('[FATAL] AI_EMBEDDING_DIMS must be a positive integer.');
    }
    if (!config.qdrantUrl) {
      throw new Error('[FATAL] QDRANT_URL is required for production RAG retrieval.');
    }
  }

  if (!config.databaseUrl) {
    throw new Error('[FATAL] DATABASE_URL is required in production.');
  }

  if (config.publicPilotEnabled && !config.publicPilotAcknowledged) {
    throw new Error(
      '[FATAL] PUBLIC_PILOT_ENABLED=true requires PUBLIC_PILOT_ACKNOWLEDGED=true (institutional sign-off attestation).',
    );
  }

  if (config.publicPilotEnabled && config.publicPilotAcknowledged && config.aiProvider === 'mock' && !config.allowMockInProd) {
    throw new Error('[FATAL] Public pilot cannot run with mock AI provider.');
  }

  if (config.allowPublicRegister) {
    // eslint-disable-next-line no-console
    console.warn(
      '[WARN] ALLOW_PUBLIC_REGISTER=true in production — prefer IdP provisioning / admin invite only.',
    );
  }
}

let cached: AppConfig | null = null;

export function getAppConfig(): AppConfig {
  if (!cached) cached = loadAppConfig();
  return cached;
}
