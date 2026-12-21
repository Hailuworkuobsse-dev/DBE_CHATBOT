import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaService } from './prisma.service';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { FeedbackController } from './feedback.controller';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeService } from './knowledge.service';
import { AIProvider } from './providers/ai.provider';
import { MockAIProvider } from './providers/mock.provider';
import { OpenAICompatibleProvider } from './providers/openai-compatible.provider';
import {
  EmbeddingProvider,
  MockEmbeddingProvider,
  OpenAICompatibleEmbeddingProvider,
} from './providers/embedding.provider';
import { RetrievalService } from './retrieval.service';
import { QdrantService } from './qdrant.service';
import { IngestionService } from './ingestion.service';
import { IngestionController } from './ingestion.controller';
import { AuthService } from './auth/auth.service';
import { AuthController } from './auth/auth.controller';
import { JwtStrategy } from './auth/jwt.strategy';
import { HealthController } from './health.controller';
import { GroundingService } from './grounding.service';
import { ObjectStorageService } from './storage/object-storage.service';
import { IngestionQueueService } from './queue/ingestion.queue';
import { OidcService } from './auth/oidc.service';
import { MetricsService } from './metrics/metrics.service';
import { MetricsController } from './metrics/metrics.controller';
import { getAppConfig } from './config/app.config';

const config = getAppConfig();

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({
      secret: config.jwtSecret,
      signOptions: { expiresIn: config.jwtExpiresIn },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: config.rateLimitTtlMs,
        limit: config.rateLimitMax,
      },
    ]),
  ],
  controllers: [
    ChatController,
    FeedbackController,
    KnowledgeController,
    IngestionController,
    AuthController,
    HealthController,
    MetricsController,
  ],
  providers: [
    PrismaService,
    ChatService,
    KnowledgeService,
    RetrievalService,
    QdrantService,
    IngestionService,
    AuthService,
    JwtStrategy,
    GroundingService,
    ObjectStorageService,
    IngestionQueueService,
    OidcService,
    MetricsService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    {
      provide: AIProvider,
      useFactory: () =>
        config.aiProvider === 'openai-compatible'
          ? new OpenAICompatibleProvider()
          : new MockAIProvider(),
    },
    {
      provide: EmbeddingProvider,
      useFactory: () =>
        config.aiProvider === 'openai-compatible' && process.env.AI_EMBEDDING_MODEL
          ? new OpenAICompatibleEmbeddingProvider()
          : new MockEmbeddingProvider(),
    },
  ],
})
export class AppModule {}
