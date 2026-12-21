import {
  Controller,
  Post,
  Get,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Body,
  Req,
  BadRequestException,
  NotFoundException,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { IngestionService } from './ingestion.service';
import { IngestionQueueService } from './queue/ingestion.queue';
import { ObjectStorageService } from './storage/object-storage.service';
import { PrismaService } from './prisma.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles.decorator';
import { getAppConfig } from './config/app.config';

class IngestMetaDto {
  @IsOptional() @IsString() @MaxLength(300) title?: string;
  @IsOptional() @IsIn(['PUBLIC', 'STAFF_RESTRICTED']) visibility?: 'PUBLIC' | 'STAFF_RESTRICTED';
  @IsOptional() @IsIn(['en', 'am']) language?: string;
  @IsOptional() @IsString() @MaxLength(80) ownerDept?: string;
  @IsOptional() @IsIn(['true', 'false']) autoApprove?: string;
  @IsOptional() @IsIn(['true', 'false']) async?: string;
}

const ALLOWED_EXTENSIONS = /\.(pdf|docx|doc|xlsx|xls|csv|txt|md)$/i;

@Controller('ingestion')
export class IngestionController {
  constructor(
    private readonly ingestion: IngestionService,
    private readonly queue: IngestionQueueService,
    private readonly storage: ObjectStorageService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('upload')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: Number(process.env.UPLOAD_MAX_BYTES || 15 * 1024 * 1024),
        files: 1,
      },
      fileFilter: (_req, file, cb) => {
        const config = getAppConfig();
        const mimeOk =
          config.allowedUploadMimes.includes(file.mimetype) ||
          file.mimetype === 'application/octet-stream';
        const extOk = ALLOWED_EXTENSIONS.test(file.originalname || '');
        if (!mimeOk && !extOk) {
          return cb(
            new BadRequestException(
              `Unsupported file type: ${file.mimetype} (${file.originalname})`,
            ) as any,
            false,
          );
        }
        if (!extOk) {
          return cb(new BadRequestException('File extension not allowed') as any, false);
        }
        cb(null, true);
      },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() meta: IngestMetaDto,
    @Req() req: any,
  ) {
    if (!file) throw new BadRequestException('file is required');

    const config = getAppConfig();
    const requestedAuto =
      meta.autoApprove === 'true' && ['REVIEWER', 'ADMIN'].includes(req.user.role);
    const autoApprove = config.autoApproveUploads && requestedAuto;
    const preferAsync = meta.async !== 'false';

    // Async path when queue is available (Phase B default)
    if (preferAsync && this.queue.isEnabled()) {
      const job = await this.prisma.ingestionJob.create({
        data: {
          fileName: file.originalname,
          mimeType: file.mimetype,
          status: 'PENDING',
          createdBy: req.user.id,
        },
      });

      let storageKey: string | undefined;
      let bufferBase64: string | undefined;

      if (this.storage.isEnabled()) {
        storageKey = this.storage.buildKey({ jobId: job.id, fileName: file.originalname });
        await this.storage.putObject(storageKey, file.buffer, file.mimetype);
      } else {
        // Fallback for local dev without MinIO — keep payload in Redis job (size-limited)
        if (file.buffer.length > 4 * 1024 * 1024) {
          throw new BadRequestException(
            'File too large for inline queue payload; configure S3/MinIO (S3_ENDPOINT)',
          );
        }
        bufferBase64 = file.buffer.toString('base64');
      }

      const queued = await this.queue.enqueue({
        jobId: job.id,
        storageKey,
        bufferBase64,
        fileName: file.originalname,
        mimeType: file.mimetype,
        title: meta.title,
        visibility: meta.visibility,
        language: meta.language,
        ownerDept: meta.ownerDept || req.user.department,
        createdBy: req.user.id,
        autoApprove,
      });

      return {
        status: 'QUEUED',
        jobId: job.id,
        queueJobId: queued.queueJobId,
        storageKey,
        message: 'Ingestion accepted. Poll GET /api/v1/ingestion/jobs/:id for status.',
      };
    }

    // Synchronous fallback
    return this.ingestion.ingestFile({
      buffer: file.buffer,
      fileName: file.originalname,
      mimeType: file.mimetype,
      title: meta.title,
      visibility: meta.visibility,
      language: meta.language,
      ownerDept: meta.ownerDept || req.user.department,
      createdBy: req.user.id,
      autoApprove,
    });
  }

  @Get('jobs/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  async jobStatus(@Param('id') id: string) {
    const job = await this.prisma.ingestionJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundException('Job not found');
    return job;
  }

  @Get('jobs')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  async listJobs(@Query('limit') limit?: string) {
    return this.prisma.ingestionJob.findMany({
      take: Math.min(Number(limit) || 50, 100),
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('reindex')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async reindex() {
    return this.ingestion.reindexApprovedChunks(1000);
  }
}
