import { TRPCError } from '@trpc/server'

// Standardized error types for consistent error handling
export const ErrorCodes = {
  // Authentication & Authorization
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  
  // Validation
  INVALID_INPUT: 'BAD_REQUEST',
  MISSING_REQUIRED_FIELD: 'BAD_REQUEST',
  VALIDATION_FAILED: 'BAD_REQUEST',
  
  // Resources
  RESOURCE_NOT_FOUND: 'NOT_FOUND',
  RESOURCE_CONFLICT: 'CONFLICT',
  RESOURCE_GONE: 'GONE',
  
  // File Operations
  FILE_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_FILE_TYPE: 'BAD_REQUEST',
  FILE_UPLOAD_FAILED: 'INTERNAL_SERVER_ERROR',
  FILE_NOT_FOUND: 'NOT_FOUND',
  
  // Processing
  PROCESSING_FAILED: 'INTERNAL_SERVER_ERROR',
  PROCESSING_TIMEOUT: 'TIMEOUT',
  QUEUE_FULL: 'SERVICE_UNAVAILABLE',
  
  // Rate Limiting
  RATE_LIMIT_EXCEEDED: 'TOO_MANY_REQUESTS',
  
  // System
  DATABASE_ERROR: 'INTERNAL_SERVER_ERROR',
  EXTERNAL_SERVICE_ERROR: 'INTERNAL_SERVER_ERROR',
  SYSTEM_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const

// Error factory functions for consistent error creation
export const createAuthError = (message: string = 'Authentication required') => {
  return new TRPCError({
    code: 'UNAUTHORIZED',
    message,
  })
}

export const createForbiddenError = (message: string = 'Access denied') => {
  return new TRPCError({
    code: 'FORBIDDEN',
    message,
  })
}

export const createValidationError = (message: string, field?: string) => {
  return new TRPCError({
    code: 'BAD_REQUEST',
    message: field ? `${field}: ${message}` : message,
  })
}

export const createNotFoundError = (resource: string = 'Resource') => {
  return new TRPCError({
    code: 'NOT_FOUND',
    message: `${resource} not found`,
  })
}

export const createConflictError = (message: string) => {
  return new TRPCError({
    code: 'CONFLICT',
    message,
  })
}

export const createFileError = (message: string, type: 'size' | 'type' | 'upload' | 'not_found') => {
  const codeMap = {
    size: 'PAYLOAD_TOO_LARGE' as const,
    type: 'BAD_REQUEST' as const,
    upload: 'INTERNAL_SERVER_ERROR' as const,
    not_found: 'NOT_FOUND' as const,
  }

  return new TRPCError({
    code: codeMap[type],
    message,
  })
}

export const createProcessingError = (message: string, type: 'failed' | 'timeout' | 'queue_full') => {
  const codeMap = {
    failed: 'INTERNAL_SERVER_ERROR' as const,
    timeout: 'TIMEOUT' as const,
    queue_full: 'SERVICE_UNAVAILABLE' as const,
  }

  return new TRPCError({
    code: codeMap[type],
    message,
  })
}

export const createRateLimitError = (message: string = 'Too many requests') => {
  return new TRPCError({
    code: 'TOO_MANY_REQUESTS',
    message,
  })
}

export const createSystemError = (message: string = 'Internal server error', cause?: unknown) => {
  return new TRPCError({
    code: 'INTERNAL_SERVER_ERROR',
    message,
    cause,
  })
}

// Error context helpers for logging and debugging
export const logError = (error: unknown, context: {
  procedure?: string
  userId?: string
  input?: unknown
  timestamp?: Date
}) => {
  const errorInfo = {
    ...context,
    timestamp: context.timestamp || new Date(),
    error: error instanceof Error ? {
      name: error.name,
      message: error.message,
      stack: error.stack,
    } : error,
  }

  console.error('tRPC Error:', JSON.stringify(errorInfo, null, 2))
  
  // In production, you might want to send this to an error tracking service
  // like Sentry, LogRocket, or Bugsnag
}

// Utility to check if error is a tRPC error
export const isTRPCError = (error: unknown): error is TRPCError => {
  return error instanceof TRPCError
}

// Utility to extract error details for client consumption
export const getErrorDetails = (error: unknown) => {
  if (isTRPCError(error)) {
    return {
      code: error.code,
      message: error.message,
      data: undefined, // TRPCError doesn't have a data property in this version
    }
  }

  if (error instanceof Error) {
    return {
      code: 'INTERNAL_SERVER_ERROR',
      message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong',
      data: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    }
  }

  return {
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Unknown error occurred',
    data: undefined,
  }
}