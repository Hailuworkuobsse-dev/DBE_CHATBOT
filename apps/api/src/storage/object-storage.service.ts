import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import { Readable } from 'stream';

@Injectable()
export class ObjectStorageService implements OnModuleInit {
  private readonly logger = new Logger(ObjectStorageService.name);
  private client: S3Client | null = null;
  private bucket = process.env.S3_BUCKET || 'dbe-knowledge';
  private enabled = false;

  async onModuleInit() {
    const endpoint = process.env.S3_ENDPOINT;
    if (!endpoint) {
      this.logger.warn('S3_ENDPOINT not set — object storage disabled (buffers only)');
      return;
    }
    this.client = new S3Client({
      region: process.env.S3_REGION || 'us-east-1',
      endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY || 'dbe_minio',
        secretAccessKey: process.env.S3_SECRET_KEY || 'dbe_minio_local_password',
      },
    });
    this.enabled = true;
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`Created bucket ${this.bucket}`);
      } catch (err) {
        this.logger.warn(`Could not ensure bucket ${this.bucket}: ${err}`);
      }
    }
  }

  isEnabled() {
    return this.enabled && !!this.client;
  }

  async putObject(key: string, body: Buffer, contentType?: string): Promise<string> {
    if (!this.client) {
      throw new Error('Object storage is not configured');
    }
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType || 'application/octet-stream',
      }),
    );
    return key;
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    if (!this.client) {
      throw new Error('Object storage is not configured');
    }
    const out = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    const stream = out.Body as Readable;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  buildKey(parts: { jobId?: string; fileName: string }) {
    const safe = parts.fileName.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 120);
    const id = parts.jobId || Date.now().toString(36);
    return `ingest/${new Date().toISOString().slice(0, 10)}/${id}/${safe}`;
  }
}
