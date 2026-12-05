import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode = 500,
    code = 'INTERNAL_ERROR',
    details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function globalErrorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply
) {
  if (error instanceof ZodError) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      },
    });
  }

  if (error instanceof AppError) {
    return reply.status(error.statusCode).send({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return reply.status(409).send({
        error: {
          code: 'DUPLICATE_RESOURCE',
          message: 'A record with this unique identifier already exists.',
        },
      });
    }
    if (error.code === 'P2025') {
      return reply.status(404).send({
        error: {
          code: 'RESOURCE_NOT_FOUND',
          message: 'Requested record was not found.',
        },
      });
    }
  }

  const fastifyErr = error as FastifyError;
  if (fastifyErr.validation) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: fastifyErr.message,
        details: fastifyErr.validation,
      },
    });
  }

  const statusCode =
    typeof fastifyErr.statusCode === 'number' && fastifyErr.statusCode >= 400
      ? fastifyErr.statusCode
      : 500;

  request.log.error({ err: error, reqId: request.id }, 'Unhandled request error');

  return reply.status(statusCode).send({
    error: {
      code: statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR',
      message:
        statusCode >= 500
          ? 'An unexpected internal error occurred.'
          : error.message || 'Request failed.',
    },
  });
}
