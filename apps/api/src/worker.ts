/**
 * Dedicated ingestion worker process entrypoint (Phase C).
 * Run: node dist/worker.js  (or nest/ts-node in dev)
 * The API process can also host an in-process worker; use this for scale-out.
 */
import 'dotenv/config';
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { IngestionQueueService } from './queue/ingestion.queue';

async function bootstrap() {
  const logger = new Logger('Worker');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  const queue = app.get(IngestionQueueService);
  if (!queue.isEnabled()) {
    logger.error('Ingestion queue failed to start — check REDIS_URL');
    process.exit(1);
  }
  logger.log('Dedicated ingestion worker is running');
  // Keep process alive; BullMQ worker is started in OnModuleInit
  process.on('SIGINT', async () => {
    await app.close();
    process.exit(0);
  });
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
