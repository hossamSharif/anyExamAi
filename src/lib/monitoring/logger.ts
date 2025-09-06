import { config } from '@/lib/config'

// Logging levels
export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogContext {
  userId?: string
  requestId?: string
  sessionId?: string
  userAgent?: string
  ip?: string
  path?: string
  method?: string
  statusCode?: number
  duration?: number
  [key: string]: any
}

export interface LogEntry {
  timestamp: string
  level: LogLevel
  message: string
  context?: LogContext
  error?: {
    name: string
    message: string
    stack?: string
  }
}

class Logger {
  private isDevelopment = config.app.environment === 'development'
  private isProduction = config.app.environment === 'production'

  private formatLogEntry(entry: LogEntry): string {
    if (this.isDevelopment) {
      // Pretty format for development
      const timestamp = new Date(entry.timestamp).toLocaleTimeString()
      const level = entry.level.toUpperCase().padEnd(5)
      const context = entry.context ? ` [${JSON.stringify(entry.context)}]` : ''
      const error = entry.error ? `\n  Error: ${entry.error.name}: ${entry.error.message}` : ''
      return `${timestamp} ${level} ${entry.message}${context}${error}`
    } else {
      // JSON format for production (structured logging)
      return JSON.stringify(entry)
    }
  }

  private log(level: LogLevel, message: string, context?: LogContext, error?: Error) {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      context,
      error: error ? {
        name: error.name,
        message: error.message,
        stack: error.stack
      } : undefined
    }

    const formatted = this.formatLogEntry(entry)

    // Console output based on level
    switch (level) {
      case 'debug':
        if (this.isDevelopment) console.debug(formatted)
        break
      case 'info':
        console.info(formatted)
        break
      case 'warn':
        console.warn(formatted)
        break
      case 'error':
        console.error(formatted)
        break
    }

    // TODO: Send to external monitoring service in production
    if (this.isProduction && ['error', 'warn'].includes(level)) {
      this.sendToMonitoringService(entry)
    }
  }

  private async sendToMonitoringService(entry: LogEntry) {
    // TODO: Implement Sentry or other monitoring service integration
    // For now, just ensure errors are properly logged
    if (config.monitoring.sentryDsn && entry.level === 'error') {
      // This would integrate with Sentry in a real implementation
      // Sentry.captureException(entry.error, { contexts: { log: entry } })
    }
  }

  debug(message: string, context?: LogContext) {
    this.log('debug', message, context)
  }

  info(message: string, context?: LogContext) {
    this.log('info', message, context)
  }

  warn(message: string, context?: LogContext, error?: Error) {
    this.log('warn', message, context, error)
  }

  error(message: string, context?: LogContext, error?: Error) {
    this.log('error', message, context, error)
  }

  // Convenience methods for common scenarios
  httpRequest(method: string, path: string, statusCode: number, duration: number, context?: LogContext) {
    this.info(`${method} ${path} - ${statusCode}`, {
      ...context,
      method,
      path,
      statusCode,
      duration
    })
  }

  authEvent(event: string, userId?: string, context?: LogContext) {
    this.info(`Auth: ${event}`, {
      ...context,
      userId,
      event: 'auth'
    })
  }

  databaseOperation(operation: string, table: string, duration: number, context?: LogContext) {
    this.debug(`DB: ${operation} on ${table}`, {
      ...context,
      operation,
      table,
      duration,
      event: 'database'
    })
  }

  businessEvent(event: string, context?: LogContext) {
    this.info(`Business: ${event}`, {
      ...context,
      event: 'business'
    })
  }
}

export const logger = new Logger()

// Request ID generation for tracing
export function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

// Performance timing utility
export class Timer {
  private startTime: number

  constructor() {
    this.startTime = Date.now()
  }

  elapsed(): number {
    return Date.now() - this.startTime
  }

  log(operation: string, context?: LogContext) {
    const duration = this.elapsed()
    logger.debug(`${operation} completed`, { ...context, duration })
    return duration
  }
}