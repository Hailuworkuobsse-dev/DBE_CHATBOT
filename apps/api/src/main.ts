import 'dotenv/config';
import 'reflect-metadata';
import { ValidationPipe, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getAppConfig } from './config/app.config';
import { LoggingInterceptor } from './logging.interceptor';

async function bootstrap() {
  const config = getAppConfig();
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create(AppModule, {
    logger: config.isProd ? ['error', 'warn', 'log'] : ['error', 'warn', 'log', 'debug', 'verbose'],
  });

  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalInterceptors(new LoggingInterceptor());

  // Basic security headers without extra dependency
  app.use((req: any, res: any, next: any) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-XSS-Protection', '0');
    if (config.isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  await app.listen(config.port);
  logger.log(
    JSON.stringify({
      type: 'startup',
      port: config.port,
      env: config.nodeEnv,
      staffOnlyMode: config.staffOnlyMode,
      aiProvider: config.aiProvider,
      allowPublicRegister: config.allowPublicRegister,
      autoApproveUploads: config.autoApproveUploads,
    }),
  );
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[FATAL] bootstrap failed', err);
  process.exit(1);
});
