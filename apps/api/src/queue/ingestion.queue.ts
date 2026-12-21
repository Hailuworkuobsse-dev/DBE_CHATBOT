import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { IngestionService } from '../ingestion.service';
import { ObjectStorageService } from '../storage/object-storage.service';
import { PrismaService } from '../prisma.service';

export type IngestionJobPayload = {
  jobId: string;
  storageKey?: string;
  /** base64 — used when object storage is unavailable */
  bufferBase64?: string;
  fileName: string;
  mimeType: string;
  title?: string;
  visibility?: 'PUBLIC' | 'STAFF_RESTRICTED';
  language?: string;
  ownerDept?: string;
  createdBy?: string;
  autoApprove?: boolean;
};

@Injectable()
export class IngestionQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IngestionQueueService.name);
  private connection: IORedis | null = null;
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly ingestion: IngestionService,
    private readonly storage: ObjectStorageService,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit() {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    try {
      this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
      this.queue = new Queue('ingestion', { connection: this.connection });
      this.worker = new Worker(
        'ingestion',
        async (job: Job<IngestionJobPayload>) => this.process(job.data),
        { connection: this.connection, concurrency: Number(process.env.INGEST_CONCURRENCY || 2) },
      );
      this.worker.on('failed', (job, err) => {
        this.logger.error(`Ingestion job ${job?.id} failed: ${err.message}`);
      });
      this.logger.log('Ingestion queue worker started');
    } catch (err) {
      this.logger.warn(`Ingestion queue unavailable — sync fallback only: ${err}`);
    }
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    await this.connection?.quit();
  }

  isEnabled() {
    return !!this.queue;
  }

  async enqueue(payload: IngestionJobPayload) {
    if (!this.queue) {
      throw new Error('Ingestion queue is not available');
    }
    await this.prisma.ingestionJob.update({
      where: { id: payload.jobId },
      data: { status: 'PENDING' },
    });
    const job = await this.queue.add('ingest-file', payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 100,
      removeOnFail: 50,
    });
    return { queueJobId: job.id, jobId: payload.jobId };
  }

  private async process(data: IngestionJobPayload) {
    let buffer: Buffer;
    if (data.storageKey && this.storage.isEnabled()) {
      buffer = await this.storage.getObjectBuffer(data.storageKey);
    } else if (data.bufferBase64) {
      buffer = Buffer.from(data.bufferBase64, 'base64');
    } else {
      throw new Error('No file payload available for ingestion job');
    }

    return this.ingestion.ingestFile({
      buffer,
      fileName: data.fileName,
      mimeType: data.mimeType,
      title: data.title,
      visibility: data.visibility,
      language: data.language,
      ownerDept: data.ownerDept,
      createdBy: data.createdBy,
      autoApprove: data.autoApprove,
      existingJobId: data.jobId,
      storageKey: data.storageKey,
    });
  }
}
