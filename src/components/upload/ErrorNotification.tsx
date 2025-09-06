'use client';

import { useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AlertTriangle, X, RefreshCw, Info, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ErrorNotificationProps {
  error: string;
  onDismiss?: () => void;
  onRetry?: () => void;
  showRetry?: boolean;
  severity?: 'error' | 'warning' | 'info';
  className?: string;
}

export function ErrorNotification({
  error,
  onDismiss,
  onRetry,
  showRetry = true,
  severity = 'error',
  className
}: ErrorNotificationProps) {
  const [isDismissed, setIsDismissed] = useState(false);

  if (isDismissed) return null;

  const handleDismiss = () => {
    setIsDismissed(true);
    onDismiss?.();
  };

  const getErrorDetails = (errorMessage: string) => {
    // Parse common error patterns and provide helpful suggestions
    const errorPatterns = [
      {
        pattern: /file too large/i,
        title: 'File Size Error',
        suggestion: 'Please upload a file smaller than 10MB or compress your document.',
        helpLink: '/help/file-limits'
      },
      {
        pattern: /unsupported format/i,
        title: 'Format Not Supported',
        suggestion: 'Please upload a PDF, DOCX, or image file. Other formats are not currently supported.',
        helpLink: '/help/supported-formats'
      },
      {
        pattern: /parsing failed/i,
        title: 'Document Parsing Error',
        suggestion: 'The document could not be read. Try re-saving the file or uploading a different format.',
        helpLink: '/help/parsing-issues'
      },
      {
        pattern: /embedding.*failed/i,
        title: 'Content Analysis Error',
        suggestion: 'There was an issue analyzing your document content. This is usually temporary - please try again.',
        helpLink: '/help/analysis-errors'
      },
      {
        pattern: /network|timeout|connection/i,
        title: 'Connection Error',
        suggestion: 'Please check your internet connection and try again.',
        helpLink: '/help/connection-issues'
      },
      {
        pattern: /rate limit|too many requests/i,
        title: 'Rate Limit Exceeded',
        suggestion: 'Please wait a few minutes before uploading another document.',
        helpLink: '/help/rate-limits'
      }
    ];

    const matchedPattern = errorPatterns.find(p => p.pattern.test(errorMessage));
    
    return {
      title: matchedPattern?.title || 'Processing Error',
      suggestion: matchedPattern?.suggestion || 'An unexpected error occurred. Please try again.',
      helpLink: matchedPattern?.helpLink
    };
  };

  const { title, suggestion, helpLink } = getErrorDetails(error);

  const getAlertVariant = () => {
    switch (severity) {
      case 'warning': return 'warning';
      case 'info': return 'info';
      default: return 'destructive';
    }
  };

  const getIcon = () => {
    switch (severity) {
      case 'info': return <Info className="h-4 w-4" />;
      case 'warning': return <AlertTriangle className="h-4 w-4" />;
      default: return <AlertTriangle className="h-4 w-4" />;
    }
  };

  return (
    <Alert variant={getAlertVariant()} className={cn('relative', className)}>
      {getIcon()}
      <div className="flex-1">
        <AlertTitle className="flex items-center justify-between">
          <span>{title}</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-auto p-1 hover:bg-transparent"
            onClick={handleDismiss}
          >
            <X className="h-4 w-4" />
          </Button>
        </AlertTitle>
        <AlertDescription className="mt-2 space-y-3">
          <div className="space-y-2">
            <p className="text-sm font-medium">What happened:</p>
            <p className="text-sm bg-black bg-opacity-5 p-2 rounded font-mono">
              {error}
            </p>
          </div>
          
          <div className="space-y-2">
            <p className="text-sm font-medium">How to fix this:</p>
            <p className="text-sm">{suggestion}</p>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-opacity-20">
            <div className="flex items-center space-x-2">
              {helpLink && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={() => window.open(helpLink, '_blank')}
                >
                  <ExternalLink className="w-3 h-3 mr-1" />
                  Learn More
                </Button>
              )}
            </div>
            
            {showRetry && onRetry && (
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={onRetry}
              >
                <RefreshCw className="w-3 h-3 mr-1" />
                Try Again
              </Button>
            )}
          </div>
        </AlertDescription>
      </div>
    </Alert>
  );
}