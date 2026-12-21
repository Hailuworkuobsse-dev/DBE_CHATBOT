import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { createHash } from 'crypto';
import pdfParse from 'pdf-parse';
import * as mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { PrismaService } from './prisma.service';
import { EmbeddingProvider } from './providers/embedding.provider';
import { QdrantService } from './qdrant.service';

const CHUNK_SIZE = 900;
const CHUNK_OVERLAP = 120;

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddings: EmbeddingProvider,
    private readonly qdrant: QdrantService,
  ) {}

  async ingestFile(params: {
    buffer: Buffer;
    fileName: string;
    mimeType: string;
    title?: string;
    visibility?: 'PUBLIC' | 'STAFF_RESTRICTED';
    language?: string;
    ownerDept?: string;
    createdBy?: string;
    autoApprove?: boolean;
    existingJobId?: string;
    storageKey?: string;
  }) {
    const mime = params.mimeType || this.guessMime(params.fileName);
    const text = await this.extractText(params.buffer, mime, params.fileName);
    if (!text.trim()) {
      throw new BadRequestException('No extractable text found in the uploaded file');
    }

    const checksum = createHash('sha256').update(params.buffer).digest('hex');

    let jobId = params.existingJobId;
    if (jobId) {
      await this.prisma.ingestionJob.update({
        where: { id: jobId },
        data: { status: 'PROCESSING', error: null },
      });
    } else {
      const job = await this.prisma.ingestionJob.create({
        data: {
          fileName: params.fileName,
          mimeType: mime,
          status: 'PROCESSING',
          createdBy: params.createdBy,
        },
      });
      jobId = job.id;
    }

    try {
      const source = await this.prisma.knowledgeSource.create({
        data: {
          title: params.title || params.fileName,
          sourceType: this.sourceTypeFromMime(mime),
          ownerDept: params.ownerDept,
          authority: 'UPLOADED',
          status: params.autoApprove ? 'VERIFIED' : 'PENDING',
        },
      });

      const document = await this.prisma.document.create({
        data: {
          sourceId: source.id,
          title: params.title || params.fileName,
          mimeType: mime,
          checksum,
          storageKey: params.storageKey,
          visibility: params.visibility || 'PUBLIC',
        },
      });

      const language = params.language || this.detectLanguage(text);
      const chunks = this.chunkText(text);
      const approved = !!params.autoApprove;

      const createdChunks = await Promise.all(
        chunks.map((chunk, index) =>
          this.prisma.knowledgeChunk.create({
            data: {
              documentId: document.id,
              chunkIndex: index,
              text: chunk,
              language,
              approved,
            },
          }),
        ),
      );

      if (this.qdrant.isEnabled() && approved) {
        await this.indexChunks(createdChunks, document, source, language);
      }

      await this.prisma.ingestionJob.update({
        where: { id: jobId },
        data: {
          status: 'COMPLETED',
          documentId: document.id,
          chunkCount: createdChunks.length,
        },
      });

      await this.prisma.auditEvent.create({
        data: {
          actorRef: params.createdBy,
          action: 'INGEST_DOCUMENT',
          resource: 'Document',
          resourceId: document.id,
          metadata: {
            fileName: params.fileName,
            chunkCount: createdChunks.length,
            language,
            approved,
            storageKey: params.storageKey,
            async: !!params.existingJobId,
          },
        },
      });

      return {
        jobId,
        documentId: document.id,
        sourceId: source.id,
        chunkCount: createdChunks.length,
        language,
        approved,
        status: 'COMPLETED' as const,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.prisma.ingestionJob.update({
        where: { id: jobId },
        data: { status: 'FAILED', error: message },
      });
      this.logger.error(`Ingestion failed for ${params.fileName}: ${message}`);
      throw err;
    }
  }

  async reindexApprovedChunks(limit = 500) {
    const chunks = await this.prisma.knowledgeChunk.findMany({
      where: {
        approved: true,
        document: { source: { status: 'VERIFIED' } },
      },
      take: Math.max(1, limit),
      include: { document: { include: { source: true } } },
      orderBy: [{ id: 'asc' }],
    });

    let indexed = 0;
    let cursor: string | undefined;
    let page = chunks;
    while (page.length) {
      const byDoc = new Map<string, typeof page>();
      for (const c of page) {
        const list = byDoc.get(c.documentId) || [];
        list.push(c);
        byDoc.set(c.documentId, list);
      }

      for (const [, docChunks] of byDoc) {
        const doc = docChunks[0].document;
        await this.indexChunks(docChunks, doc, doc.source, docChunks[0].language);
        indexed += docChunks.length;
      }

      cursor = page[page.length - 1].id;
      page = await this.prisma.knowledgeChunk.findMany({
        where: {
          approved: true,
          document: { source: { status: 'VERIFIED' } },
        },
        cursor: { id: cursor },
        skip: 1,
        take: Math.max(1, limit),
        include: { document: { include: { source: true } } },
        orderBy: [{ id: 'asc' }],
      });
    }
    return { indexed };
  }

  private async indexChunks(
    chunks: Array<{ id: string; text: string; chunkIndex: number; pageNumber?: number | null; language: string }>,
    document: { id: string; title: string; visibility: string },
    source: { id: string; status: string; ownerDept?: string | null },
    language: string,
  ) {
    if (!this.qdrant.isEnabled() || !chunks.length) return;

    const vectors = await this.embeddings.embed(chunks.map((c) => c.text));
    const points = chunks.map((chunk, i) => ({
      id: this.vectorPointId(chunk.id),
      vector: vectors[i],
      payload: {
        chunkId: chunk.id,
        documentId: document.id,
        sourceId: source.id,
        title: document.title,
        language,
        visibility: document.visibility,
        sourceStatus: source.status,
        ownerDept: source.ownerDept ?? null,
        approved: true,
        chunkIndex: chunk.chunkIndex,
        pageNumber: chunk.pageNumber ?? null,
      },
    }));

    await this.qdrant.upsertPoints(points);

    await Promise.all(
      chunks.map((chunk) =>
        this.prisma.knowledgeChunk.update({
          where: { id: chunk.id },
          data: { vectorId: this.vectorPointId(chunk.id) },
        }),
      ),
    );
  }

  /** Qdrant accepts UUIDs or unsigned 64-bit integers, not Prisma CUIDs. */
  private vectorPointId(chunkId: string): string {
    const hex = createHash('sha256').update(chunkId).digest('hex').slice(0, 32);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  }

  private async extractText(buffer: Buffer, mime: string, fileName: string): Promise<string> {
    const lower = fileName.toLowerCase();
    if (mime.includes('pdf') || lower.endsWith('.pdf')) {
      const data = await (pdfParse as any)(buffer);
      return String(data.text || '');
    }
    if (
      mime.includes('wordprocessingml') ||
      mime.includes('msword') ||
      lower.endsWith('.docx') ||
      lower.endsWith('.doc')
    ) {
      const result = await mammoth.extractRawText({ buffer });
      return result.value || '';
    }
    if (
      mime.includes('spreadsheet') ||
      mime.includes('excel') ||
      lower.endsWith('.xlsx') ||
      lower.endsWith('.xls') ||
      lower.endsWith('.csv')
    ) {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const parts: string[] = [];
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(sheet);
        parts.push(`# Sheet: ${sheetName}\n${csv}`);
      }
      return parts.join('\n\n');
    }
    if (mime.startsWith('text/') || lower.endsWith('.txt') || lower.endsWith('.md')) {
      return buffer.toString('utf8');
    }
    throw new BadRequestException(`Unsupported file type: ${mime || fileName}`);
  }

  private chunkText(text: string): string[] {
    const cleaned = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (cleaned.length <= CHUNK_SIZE) return [cleaned];

    const chunks: string[] = [];
    let start = 0;
    while (start < cleaned.length) {
      let end = Math.min(start + CHUNK_SIZE, cleaned.length);
      if (end < cleaned.length) {
        const slice = cleaned.slice(start, end);
        const lastBreak = Math.max(slice.lastIndexOf('\n\n'), slice.lastIndexOf('. '), slice.lastIndexOf(' '));
        if (lastBreak > CHUNK_SIZE * 0.5) {
          end = start + lastBreak + 1;
        }
      }
      const piece = cleaned.slice(start, end).trim();
      if (piece) chunks.push(piece);
      start = Math.max(end - CHUNK_OVERLAP, end);
    }
    return chunks;
  }

  private detectLanguage(text: string): string {
    return /[\u1200-\u137F]/.test(text) ? 'am' : 'en';
  }

  private guessMime(fileName: string): string {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (lower.endsWith('.csv')) return 'text/csv';
    if (lower.endsWith('.txt')) return 'text/plain';
    return 'application/octet-stream';
  }

  private sourceTypeFromMime(mime: string): string {
    if (mime.includes('pdf')) return 'PDF';
    if (mime.includes('word')) return 'DOCX';
    if (mime.includes('sheet') || mime.includes('excel') || mime.includes('csv')) return 'EXCEL';
    return 'FILE';
  }
}
