import { assertSafeConfig, AppConfig } from '../src/config/app.config';
import { scanAndRedactPii, publicSafetyReply } from '../src/privacy/pii';

function baseConfig(over: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: 'production',
    isProd: true,
    port: 3000,
    corsOrigins: ['https://chat.example.et'],
    jwtSecret: 'a'.repeat(40),
    jwtExpiresIn: '8h',
    allowPublicRegister: false,
    staffOnlyMode: false,
    publicPilotEnabled: true,
    publicPilotAcknowledged: true,
    aiProvider: 'openai-compatible',
    allowMockInProd: false,
    autoApproveUploads: false,
    rateLimitTtlMs: 60_000,
    rateLimitMax: 60,
    publicRateLimitMax: 20,
    uploadMaxBytes: 15_000_000,
    allowedUploadMimes: ['application/pdf'],
    maxMessageChars: 4000,
    redactPiiInLogs: true,
    databaseUrl: 'mysql://u:p@localhost:3306/db',
    ...over,
  };
}

describe('Phase C public pilot gates', () => {
  const prev = { ...process.env };
  afterEach(() => {
    process.env = { ...prev };
  });

  it('requires acknowledgment when public pilot enabled',
    () => {
      expect(() =>
        assertSafeConfig(
          baseConfig({ publicPilotEnabled: true, publicPilotAcknowledged: false }),
        ),
      ).toThrow(/PUBLIC_PILOT_ACKNOWLEDGED/);
    });

  it('accepts acknowledged public pilot with real AI provider',
    () => {
      process.env.AI_BASE_URL = 'https://api.example.com';
      process.env.AI_API_KEY = 'k';
      process.env.AI_CHAT_MODEL = 'm';
      process.env.AI_EMBEDDING_MODEL = 'test-embedding-model';
      process.env.QDRANT_URL = 'http://localhost:6333';
      expect(() => assertSafeConfig(baseConfig())).not.toThrow();
    });
});

describe('Phase C PII controls', () => {
  it('redacts emails and long numeric ids',
    () => {
      const scan = scanAndRedactPii('Contact me at test@example.com id 123456789');
      expect(scan.score).toBeGreaterThan(0);
      expect(scan.redacted).toContain('REDACTED');
      expect(scan.redacted).not.toContain('test@example.com');
    });

  it('returns bilingual safety replies',
    () => {
      expect(publicSafetyReply('en').toLowerCase()).toMatch(/national id|account/);
      expect(publicSafetyReply('am').length).toBeGreaterThan(10);
    });
});
