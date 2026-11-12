import type { FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import type { ApiError } from '@minkai/shared';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

function envelope(code: string, message: string, details?: unknown): ApiError {
  return details === undefined
    ? { error: { code, message } }
    : { error: { code, message, details } };
}

export function errorHandler(error: unknown, request: FastifyRequest, reply: FastifyReply): void {
  if (error instanceof AppError) {
    void reply.status(error.status).send(envelope(error.code, error.message, error.details));
    return;
  }
  if (error instanceof ZodError) {
    void reply
      .status(400)
      .send(envelope('VALIDATION_ERROR', 'Request validation failed', error.issues));
    return;
  }
  if (error instanceof Error && 'statusCode' in error) {
    const status: unknown = error.statusCode;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      void reply.status(status).send(envelope('HTTP_ERROR', error.message));
      return;
    }
  }
  request.log.error({ err: error }, 'unhandled error');
  void reply.status(500).send(envelope('INTERNAL', 'Internal server error'));
}

export function notFoundHandler(_request: FastifyRequest, reply: FastifyReply): void {
  void reply.status(404).send(envelope('NOT_FOUND', 'Route not found'));
}
