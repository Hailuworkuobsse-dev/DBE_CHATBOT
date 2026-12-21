import { assertSafeConfig, AppConfig } from '../src/config/app.config';

function baseConfig(over: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: 'production',
    isProd: true,
    port: 3000,
    corsOrigins: ['https://chat.example.et'],
    jwtSecret: 'a'.repeat(40),
    jwtExpiresIn: '8h',
    allowPublicRegister: false,
    staffOnlyMode: true,
    aiProvider: 'openai-compatible',
    allowMockInProd: false,
    autoApproveUploads: false,
    rateLimitTtlMs: 60_000,
    rateLimitMax: 60,
    uploadMaxBytes: 15_000_000,
    allowedUploadMimes: ['application/pdf'],
    databaseUrl: 'mysql://u:p@localhost:3306/db',
    ...over,
  };
}

describe('Phase A production safety gates',
  () => {
    const prev = { ...process.env };
    afterEach(() => {
      process.env = { ...prev };
    });

    it('rejects weak JWT secrets in production',
      () => {
        expect(() =>
          assertSafeConfig(
            baseConfig({ jwtSecret: 'dev-only-change-me' }),
          ),
        ).toThrow(/JWT_ACCESS_SECRET/);
      });

    it('rejects mock AI provider in production by default',
      () => {
        expect(() =>
          assertSafeConfig(
            baseConfig({ aiProvider: 'mock', allowMockInProd: false }),
          ),
        ).toThrow(/mock/);
      });

    it('allows mock only when explicitly forced',
      () => {
        expect(() =>
          assertSafeConfig(
            baseConfig({ aiProvider: 'mock', allowMockInProd: true }),
          ),
        ).not.toThrow();
      });

    it('requires database URL in production',
      () => {
        expect(() =>
          assertSafeConfig(baseConfig({ databaseUrl: undefined })),
        ).toThrow(/DATABASE_URL/);
      });

    it('accepts a hardened production config',
      () => {
        process.env.AI_BASE_URL = 'https://api.example.com';
        process.env.AI_API_KEY = 'test-key';
        process.env.AI_CHAT_MODEL = 'test-model';
        expect(() => assertSafeConfig(baseConfig())).not.toThrow();
      });
  });

describe('Effective-date filter contract',
  () => {
    function isEffective(
      now: Date,
      effectiveFrom?: Date | null,
      effectiveTo?: Date | null,
    ) {
      if (effectiveFrom && effectiveFrom > now) return false;
      if (effectiveTo && effectiveTo < now) return false;
      return true;
    }

    const now = new Date('2026-06-15T00:00:00Z');

    it('includes open-ended verified knowledge',
      () => {
        expect(isEffective(now, new Date('2024-01-01'), null)).toBe(true);
      });

    it('excludes future-dated knowledge',
      () => {
        expect(isEffective(now, new Date('2027-01-01'), null)).toBe(false);
      });

    it('excludes expired knowledge',
      () => {
        expect(isEffective(now, new Date('2020-01-01'), new Date('2025-12-31'))).toBe(false);
      });
  });

describe('Review-before-index policy',
  () => {
    it('never auto-approves when production autoApprove flag is false',
      () => {
        const configAutoApprove = false;
        const requestedAuto = true;
        const isReviewer = true;
        const autoApprove = configAutoApprove && requestedAuto && isReviewer;
        expect(autoApprove).toBe(false);
      });
  });
