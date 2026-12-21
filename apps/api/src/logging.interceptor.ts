import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { randomUUID } from 'crypto';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const requestId = (req.headers['x-request-id'] as string) || randomUUID();
    req.requestId = requestId;
    res.setHeader('x-request-id', requestId);

    const started = Date.now();
    const { method, url } = req;
    const userId = req.user?.id;

    return next.handle().pipe(
      tap({
        next: () => {
          this.logger.log(
            JSON.stringify({
              type: 'http_access',
              requestId,
              method,
              path: url?.split('?')[0],
              statusCode: res.statusCode,
              durationMs: Date.now() - started,
              userId: userId || null,
            }),
          );
        },
        error: (err) => {
          this.logger.warn(
            JSON.stringify({
              type: 'http_error',
              requestId,
              method,
              path: url?.split('?')[0],
              durationMs: Date.now() - started,
              userId: userId || null,
              error: err?.message || 'error',
            }),
          );
        },
      }),
    );
  }
}
