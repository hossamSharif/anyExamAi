import { prisma } from '@/lib/prisma';
import { ProcessingStageType } from '@/types/processing-progress';
import { StageError } from '@/types/stage-management';

export interface ErrorCategory {
  code: string;
  title: string;
  description: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  isRetryable: boolean;
  suggestedActions: string[];
  helpLink?: string;
  estimatedResolutionTime?: number; // minutes
}

export interface ProcessingError extends StageError {
  documentId: string;
  userId: string;
  category?: ErrorCategory;
  occurrenceCount: number;
  firstOccurred: Date;
  lastOccurred: Date;
  context: {
    fileSize: number;
    fileType: string;
    userAgent?: string;
    sessionId?: string;
    [key: string]: any;
  };
}

export class ErrorHandlerService {
  private static errorCategories: Record<string, ErrorCategory> = {
    // File Processing Errors
    FILE_TOO_LARGE: {
      code: 'FILE_TOO_LARGE',
      title: 'File Size Limit Exceeded',
      description: 'The uploaded file exceeds the maximum size limit',
      severity: 'MEDIUM',
      isRetryable: false,
      suggestedActions: [
        'Compress your file or split it into smaller parts',
        'Remove unnecessary images or content',
        'Use a PDF optimizer tool',
        'Try uploading a different format (PDF vs DOCX)'
      ],
      helpLink: '/help/file-limits',
      estimatedResolutionTime: 5
    },
    UNSUPPORTED_FORMAT: {
      code: 'UNSUPPORTED_FORMAT',
      title: 'File Format Not Supported',
      description: 'This file format cannot be processed',
      severity: 'MEDIUM',
      isRetryable: false,
      suggestedActions: [
        'Convert your file to PDF, DOCX, or image format',
        'Export from the original application',
        'Use online file conversion tools',
        'Check if the file is corrupted'
      ],
      helpLink: '/help/supported-formats'
    },
    PARSING_FAILED: {
      code: 'PARSING_FAILED',
      title: 'Document Parsing Error',
      description: 'Unable to extract text from the document',
      severity: 'HIGH',
      isRetryable: true,
      suggestedActions: [
        'Try re-uploading the file',
        'Ensure the file is not corrupted',
        'Convert to a different format (PDF to DOCX)',
        'Check if the document is password-protected'
      ],
      helpLink: '/help/parsing-errors',
      estimatedResolutionTime: 2
    },
    OCR_FAILED: {
      code: 'OCR_FAILED',
      title: 'Image Text Recognition Failed',
      description: 'Could not extract text from images in the document',
      severity: 'HIGH',
      isRetryable: true,
      suggestedActions: [
        'Ensure images are clear and readable',
        'Try uploading higher resolution images',
        'Convert handwritten text to typed text',
        'Use documents with better contrast'
      ],
      helpLink: '/help/ocr-issues',
      estimatedResolutionTime: 3
    },
    
    // Network and Connection Errors
    NETWORK_ERROR: {
      code: 'NETWORK_ERROR',
      title: 'Connection Problem',
      description: 'Network connectivity issues during processing',
      severity: 'MEDIUM',
      isRetryable: true,
      suggestedActions: [
        'Check your internet connection',
        'Try again in a few moments',
        'Switch to a more stable network',
        'Close other bandwidth-heavy applications'
      ],
      estimatedResolutionTime: 1
    },
    TIMEOUT: {
      code: 'TIMEOUT',
      title: 'Processing Timeout',
      description: 'Processing took longer than expected and timed out',
      severity: 'MEDIUM',
      isRetryable: true,
      suggestedActions: [
        'Try uploading a smaller file',
        'Retry during off-peak hours',
        'Break large documents into sections',
        'Contact support if the issue persists'
      ],
      estimatedResolutionTime: 5
    },
    
    // AI Processing Errors
    EMBEDDING_FAILED: {
      code: 'EMBEDDING_FAILED',
      title: 'Content Analysis Error',
      description: 'Failed to analyze document content for exam generation',
      severity: 'HIGH',
      isRetryable: true,
      suggestedActions: [
        'Retry processing',
        'Ensure content is in a supported language',
        'Check if document has sufficient text content',
        'Contact support with document details'
      ],
      helpLink: '/help/analysis-errors',
      estimatedResolutionTime: 2
    },
    CONTENT_QUALITY_LOW: {
      code: 'CONTENT_QUALITY_LOW',
      title: 'Low Content Quality',
      description: 'Document content quality is too low for exam generation',
      severity: 'MEDIUM',
      isRetryable: false,
      suggestedActions: [
        'Upload documents with more educational content',
        'Ensure text is clear and well-structured',
        'Avoid documents with mostly images or tables',
        'Use academic or educational materials'
      ],
      helpLink: '/help/content-quality'
    },
    
    // System Errors
    RATE_LIMIT_EXCEEDED: {
      code: 'RATE_LIMIT_EXCEEDED',
      title: 'Too Many Requests',
      description: 'Processing limit exceeded for your account',
      severity: 'LOW',
      isRetryable: true,
      suggestedActions: [
        'Wait a few minutes before trying again',
        'Upgrade your plan for higher limits',
        'Process documents during off-peak hours',
        'Contact support for limit increases'
      ],
      helpLink: '/help/rate-limits',
      estimatedResolutionTime: 15
    },
    STORAGE_ERROR: {
      code: 'STORAGE_ERROR',
      title: 'File Storage Issue',
      description: 'Problem storing or retrieving your document',
      severity: 'HIGH',
      isRetryable: true,
      suggestedActions: [
        'Try uploading again',
        'Check your available storage space',
        'Clear browser cache and cookies',
        'Contact support if issue persists'
      ],
      estimatedResolutionTime: 2
    },
    
    // Generic Errors
    UNKNOWN_ERROR: {
      code: 'UNKNOWN_ERROR',
      title: 'Unexpected Error',
      description: 'An unexpected error occurred during processing',
      severity: 'MEDIUM',
      isRetryable: true,
      suggestedActions: [
        'Try the operation again',
        'Refresh the page and retry',
        'Check browser console for details',
        'Contact support with error details'
      ],
      estimatedResolutionTime: 3
    }
  };

  // Categorize and enrich error information
  static categorizeError(
    error: any,
    stage: ProcessingStageType,
    context: Record<string, any> = {}
  ): ProcessingError {
    const errorCode = this.determineErrorCode(error, stage, context);
    const category = this.errorCategories[errorCode] || this.errorCategories.UNKNOWN_ERROR;
    
    const now = new Date();
    
    return {
      stage_name: stage,
      error_code: errorCode,
      error_message: this.sanitizeErrorMessage(error.message || String(error)),
      error_context: {
        originalError: error.name || 'Error',
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
        stage,
        ...context
      },
      timestamp: now,
      documentId: context.documentId || '',
      userId: context.userId || '',
      category,
      occurrenceCount: 1,
      firstOccurred: now,
      lastOccurred: now,
      context: {
        fileSize: context.fileSize || 0,
        fileType: context.fileType || 'unknown',
        userAgent: context.userAgent,
        sessionId: context.sessionId,
        ...context
      },
      recovery_suggestion: category.suggestedActions[0] // Primary suggestion
    };
  }

  // Log error to database and monitoring systems
  static async logError(error: ProcessingError): Promise<void> {
    try {
      // Store in database for analytics
      await prisma.$executeRaw`
        INSERT INTO processing_errors (
          document_id, user_id, stage_name, error_code, error_message, 
          error_context, occurrence_count, first_occurred, last_occurred,
          severity, is_retryable
        ) VALUES (
          ${error.documentId}, ${error.userId}, ${error.stage_name}, 
          ${error.error_code}, ${error.error_message}, ${JSON.stringify(error.error_context)},
          ${error.occurrenceCount}, ${error.firstOccurred}, ${error.lastOccurred},
          ${error.category?.severity || 'MEDIUM'}, ${error.category?.isRetryable || true}
        )
        ON CONFLICT (document_id, stage_name, error_code) 
        DO UPDATE SET
          occurrence_count = processing_errors.occurrence_count + 1,
          last_occurred = ${error.lastOccurred},
          error_context = ${JSON.stringify(error.error_context)}
      `;

      // Send to external monitoring if configured
      if (process.env.SENTRY_DSN && error.category?.severity === 'CRITICAL') {
        this.sendToMonitoring(error);
      }

      // Log for development debugging
      if (process.env.NODE_ENV === 'development') {
        console.error('Processing Error:', {
          code: error.error_code,
          stage: error.stage_name,
          message: error.error_message,
          context: error.error_context
        });
      }

    } catch (dbError) {
      console.error('Failed to log processing error:', dbError);
    }
  }

  // Get error recovery suggestions
  static getRecoverySuggestions(error: ProcessingError): {
    canRetry: boolean;
    retryDelay: number; // milliseconds
    suggestions: string[];
    helpLink?: string;
    escalationRequired: boolean;
  } {
    const category = error.category || this.errorCategories.UNKNOWN_ERROR;
    
    return {
      canRetry: category.isRetryable && error.occurrenceCount < 3,
      retryDelay: this.calculateRetryDelay(error.occurrenceCount),
      suggestions: category.suggestedActions,
      helpLink: category.helpLink,
      escalationRequired: category.severity === 'CRITICAL' || error.occurrenceCount >= 3
    };
  }

  // Analyze error patterns for system health
  static async getErrorAnalytics(timeRange: 'hour' | 'day' | 'week' = 'day'): Promise<{
    totalErrors: number;
    errorsByStage: Record<ProcessingStageType, number>;
    errorsByCode: Record<string, number>;
    retrySuccessRate: number;
    topIssues: Array<{
      code: string;
      count: number;
      affectedUsers: number;
      category: ErrorCategory;
    }>;
  }> {
    const timeCondition = timeRange === 'hour' 
      ? "last_occurred > NOW() - INTERVAL '1 hour'"
      : timeRange === 'day'
      ? "last_occurred > NOW() - INTERVAL '1 day'" 
      : "last_occurred > NOW() - INTERVAL '1 week'";

    const errorStats = await prisma.$queryRaw<any[]>`
      SELECT 
        error_code,
        stage_name,
        COUNT(*) as error_count,
        COUNT(DISTINCT user_id) as affected_users,
        AVG(occurrence_count) as avg_occurrences,
        SUM(CASE WHEN occurrence_count = 1 THEN 1 ELSE 0 END) as single_occurrence,
        SUM(occurrence_count) as total_occurrences
      FROM processing_errors
      WHERE ${timeCondition}
      GROUP BY error_code, stage_name
      ORDER BY error_count DESC
    `;

    const totalErrors = errorStats.reduce((sum, stat) => sum + stat.error_count, 0);
    const errorsByStage: Record<string, number> = {};
    const errorsByCode: Record<string, number> = {};
    const topIssues = [];

    for (const stat of errorStats) {
      errorsByStage[stat.stage_name] = (errorsByStage[stat.stage_name] || 0) + stat.error_count;
      errorsByCode[stat.error_code] = (errorsByCode[stat.error_code] || 0) + stat.error_count;
      
      topIssues.push({
        code: stat.error_code,
        count: stat.error_count,
        affectedUsers: stat.affected_users,
        category: this.errorCategories[stat.error_code] || this.errorCategories.UNKNOWN_ERROR
      });
    }

    // Calculate retry success rate
    const totalOccurrences = errorStats.reduce((sum, stat) => sum + stat.total_occurrences, 0);
    const singleOccurrences = errorStats.reduce((sum, stat) => sum + stat.single_occurrence, 0);
    const retrySuccessRate = totalOccurrences > 0 
      ? ((totalOccurrences - singleOccurrences) / totalOccurrences) * 100 
      : 0;

    return {
      totalErrors,
      errorsByStage: errorsByStage as Record<ProcessingStageType, number>,
      errorsByCode,
      retrySuccessRate: Math.round(retrySuccessRate * 10) / 10,
      topIssues: topIssues.slice(0, 10)
    };
  }

  // Determine error code from error object and context
  private static determineErrorCode(error: any, stage: ProcessingStageType, context: any): string {
    const message = (error.message || '').toLowerCase();
    
    // File size errors
    if (message.includes('file too large') || message.includes('size limit') || message.includes('payload too large')) {
      return 'FILE_TOO_LARGE';
    }
    
    // Format errors
    if (message.includes('unsupported') || message.includes('invalid format') || message.includes('cannot parse')) {
      return 'UNSUPPORTED_FORMAT';
    }
    
    // Network errors
    if (message.includes('network') || message.includes('connection') || message.includes('fetch')) {
      return 'NETWORK_ERROR';
    }
    
    // Timeout errors
    if (message.includes('timeout') || message.includes('timed out')) {
      return 'TIMEOUT';
    }
    
    // Rate limiting
    if (message.includes('rate limit') || message.includes('too many requests') || error.status === 429) {
      return 'RATE_LIMIT_EXCEEDED';
    }
    
    // Stage-specific errors
    if (stage === 'PARSING') {
      if (message.includes('ocr') || message.includes('image') || message.includes('text recognition')) {
        return 'OCR_FAILED';
      }
      return 'PARSING_FAILED';
    } else if (stage === 'EMBEDDING') {
      return 'EMBEDDING_FAILED';
    }
    
    // Storage errors
    if (message.includes('storage') || message.includes('s3') || message.includes('upload') || message.includes('download')) {
      return 'STORAGE_ERROR';
    }
    
    return 'UNKNOWN_ERROR';
  }

  private static sanitizeErrorMessage(message: string): string {
    // Remove sensitive information and stack traces
    return message
      .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '[EMAIL]')
      .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP]')
      .replace(/\/[^\s]+/g, '[PATH]')
      .substring(0, 500); // Limit length
  }

  private static calculateRetryDelay(attemptCount: number): number {
    // Exponential backoff with jitter
    const baseDelay = 1000; // 1 second
    const maxDelay = 30000; // 30 seconds
    const delay = Math.min(baseDelay * Math.pow(2, attemptCount - 1), maxDelay);
    const jitter = Math.random() * 0.1 * delay;
    return Math.round(delay + jitter);
  }

  private static sendToMonitoring(error: ProcessingError): void {
    // Implementation would depend on monitoring service (Sentry, DataDog, etc.)
    console.error('CRITICAL ERROR - Would send to monitoring:', error);
  }
}