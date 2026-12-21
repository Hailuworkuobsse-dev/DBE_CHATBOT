import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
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

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({
      secret: process.env.JWT_ACCESS_SECRET || 'dev-only-change-me',
      signOptions: { expiresIn: process.env.JWT_EXPIRES_IN || '8h' },
    }),
  ],
  controllers: [
    ChatController,
    FeedbackController,
    KnowledgeController,
    IngestionController,
    AuthController,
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
    {
      provide: AIProvider,
      useFactory: () =>
        process.env.AI_PROVIDER === 'openai-compatible'
          ? new OpenAICompatibleProvider()
          : new MockAIProvider(),
    },
    {
      provide: EmbeddingProvider,
      useFactory: () =>
        process.env.AI_PROVIDER === 'openai-compatible' && process.env.AI_EMBEDDING_MODEL
          ? new OpenAICompatibleEmbeddingProvider()
          : new MockEmbeddingProvider(),
    },
  ],
})
export class AppModule {}
