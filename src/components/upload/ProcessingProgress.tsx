'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { CheckCircle, XCircle, Clock, AlertTriangle } from 'lucide-react';
import { ProcessingProgress as ProcessingProgressType, ProcessingStage } from '@/types/processing-progress';
import { StageIndicator } from './StageIndicator';
import { ErrorNotification } from './ErrorNotification';
import { CancellationDialog } from './CancellationDialog';
import { cn } from '@/lib/utils';
import { api } from '@/lib/trpc/client';
import { useProgressRecovery } from '@/hooks/useProgressRecovery';
import { ProgressPersistenceService } from '@/lib/services/processing/progress-persistence';

interface ProcessingProgressProps {
  documentId: string;
  userId: string;
  sessionId?: string;
  onComplete?: () => void;
  onError?: (error: string) => void;
  onCancel?: () => void;
  className?: string;
}

export function ProcessingProgress({
  documentId,
  userId,
  sessionId,
  onComplete,
  onError,
  onCancel,
  className
}: ProcessingProgressProps) {
  const [progress, setProgress] = useState<ProcessingProgressType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCancelDialog, setShowCancelDialog] = useState(false);

  // Use progress recovery hook
  const { persistProgress } = useProgressRecovery(userId, { autoRecover: false });

  useEffect(() => {
    loadProgress();
    
    // TODO: Replace with tRPC subscription when implemented
    const interval = setInterval(loadProgress, 2000); // Poll every 2 seconds for now
    return () => clearInterval(interval);
  }, [documentId]);

  const loadProgress = async () => {
    try {
      setError(null);
      
      // First attempt to load from persistence (faster recovery)
      const persistedProgress = await ProgressPersistenceService.loadProgress(documentId, userId);
      if (persistedProgress && !progress) {
        setProgress(persistedProgress.progress);
        setLoading(false);
      }

      // Then load fresh data from server using tRPC
      const progressData = await api.progress.getProcessingProgress.query(documentId);
      setProgress(progressData as ProcessingProgressType);
      setLoading(false);

      // Persist the current progress
      await persistProgress(documentId, progressData as ProcessingProgressType, sessionId);

      // Check if processing is complete
      if (progressData.overall_progress_percent >= 100) {
        // Clean up persistence when complete
        await ProgressPersistenceService.removeProgress(documentId);
        onComplete?.();
      }

      // Check for errors
      if (progressData.processing_errors.length > 0) {
        const latestError = progressData.processing_errors[progressData.processing_errors.length - 1];
        setError(latestError);
        onError?.(latestError);
      }
    } catch (err: any) {
      console.error('Failed to load progress:', err);
      setError(err.message || 'Failed to load processing status');
      setLoading(false);
    }
  };

  const cancelMutation = api.progress.cancelProcessing.useMutation();

  const handleCancel = async (reason?: string, force?: boolean) => {
    if (!progress?.can_cancel && !force) return;
    
    try {
      const result = await cancelMutation.mutateAsync({
        documentId,
        reason,
        force: force || false
      });
      
      if (result.success) {
        onCancel?.();
        setShowCancelDialog(false);
        
        // If cleanup is required, show status
        if (result.cleanupRequired) {
          setProgress(prev => prev ? {
            ...prev,
            current_stage: 'CANCELLING',
            overall_progress_percent: 0,
            processing_errors: [...prev.processing_errors, 'Processing cancelled - cleaning up...']
          } : null);
        }
      }
    } catch (err: any) {
      console.error('Failed to cancel processing:', err);
      setError(err.message || 'Failed to cancel processing');
    }
  };

  const formatTimeRemaining = (seconds: number): string => {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
    return `${Math.round(seconds / 3600)}h`;
  };

  const formatTimeWithConfidence = (estimatedTime: Date, confidence?: number): string => {
    const remainingSeconds = Math.max(0, (estimatedTime.getTime() - Date.now()) / 1000);
    const timeStr = formatTimeRemaining(remainingSeconds);
    
    if (confidence && confidence < 0.7) {
      return `~${timeStr} (estimated)`;
    } else if (confidence && confidence > 0.8) {
      return `${timeStr} (high confidence)`;
    }
    
    return timeStr;
  };

  const getStatusIcon = (stage: ProcessingStage) => {
    if (stage.error_message) return <XCircle className="w-4 h-4 text-red-500" />;
    if (stage.completed_at) return <CheckCircle className="w-4 h-4 text-green-500" />;
    if (stage.progress_percent > 0) return <Clock className="w-4 h-4 text-blue-500 animate-pulse" />;
    return <div className="w-4 h-4 rounded-full border-2 border-gray-300" />;
  };

  if (loading) {
    return (
      <Card className={cn('w-full', className)}>
        <CardContent className="p-6">
          <div className="space-y-4">
            <div className="animate-pulse space-y-3">
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              <div className="h-2 bg-gray-200 rounded"></div>
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center space-x-2">
                    <div className="w-4 h-4 bg-gray-200 rounded-full"></div>
                    <div className="h-3 bg-gray-200 rounded flex-1"></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!progress) {
    return (
      <Card className={cn('w-full', className)}>
        <CardContent className="p-6">
          <div className="text-center text-gray-500">
            <AlertTriangle className="w-8 h-8 mx-auto mb-2" />
            <p>Unable to load processing status</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const currentStage = progress.stages.find(s => s.stage_name === progress.current_stage);
  const estimatedTimeRemaining = progress.estimated_completion_time 
    ? Math.max(0, (progress.estimated_completion_time.getTime() - Date.now()) / 1000)
    : 0;

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>Processing Document</span>
          {progress.can_cancel && (
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setShowCancelDialog(true)}
            >
              Cancel
            </Button>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Overall Progress */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium">Overall Progress</span>
            <span className="text-sm text-gray-600">
              {progress.overall_progress_percent}%
            </span>
          </div>
          <Progress value={progress.overall_progress_percent} className="h-2" />
          {estimatedTimeRemaining > 0 && progress.estimated_completion_time && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500">
                Estimated time remaining: {formatTimeWithConfidence(
                  progress.estimated_completion_time,
                  currentStage?.stage_metadata?.confidence as number
                )}
              </span>
              {currentStage?.stage_metadata?.confidence && (
                <span className={`px-2 py-1 rounded text-xs ${
                  currentStage.stage_metadata.confidence > 0.8 
                    ? 'bg-green-100 text-green-700'
                    : currentStage.stage_metadata.confidence > 0.6
                    ? 'bg-yellow-100 text-yellow-700'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {Math.round(currentStage.stage_metadata.confidence * 100)}% confidence
                </span>
              )}
            </div>
          )}
        </div>

        {/* Stage Progress */}
        <div className="space-y-4">
          <h4 className="text-sm font-medium">Processing Stages</h4>
          <div className="space-y-3">
            {progress.stages.map((stage) => (
              <StageIndicator
                key={stage.stage_name}
                stage={stage}
                isActive={stage.stage_name === progress.current_stage}
                icon={getStatusIcon(stage)}
              />
            ))}
          </div>
        </div>

        {/* Current Stage Details */}
        {currentStage && (
          <div className="p-4 bg-blue-50 rounded-lg">
            <div className="flex items-center space-x-2 mb-2">
              <Clock className="w-4 h-4 text-blue-600" />
              <span className="text-sm font-medium text-blue-900">
                Currently: {currentStage.stage_metadata.description || currentStage.stage_name}
              </span>
            </div>
            <Progress value={currentStage.progress_percent} className="h-1" />
            <p className="text-xs text-blue-700 mt-1">
              {currentStage.progress_percent}% complete
            </p>
          </div>
        )}

        {/* Error Display */}
        {error && (
          <ErrorNotification
            error={error}
            onDismiss={() => setError(null)}
            onRetry={() => loadProgress()}
          />
        )}

        {/* Processing Errors */}
        {progress.processing_errors.length > 0 && (
          <div className="space-y-2">
            {progress.processing_errors.slice(-3).map((err, index) => (
              <ErrorNotification
                key={index}
                error={err}
                onDismiss={() => {
                  // Remove this error from the list
                  setProgress(prev => prev ? {
                    ...prev,
                    processing_errors: prev.processing_errors.filter((_, i) => 
                      i !== progress.processing_errors.length - 3 + index
                    )
                  } : null);
                }}
              />
            ))}
          </div>
        )}
      </CardContent>

      {/* Cancellation Dialog */}
      {showCancelDialog && (
        <CancellationDialog
          isOpen={showCancelDialog}
          onClose={() => setShowCancelDialog(false)}
          onConfirm={handleCancel}
          documentId={documentId}
          currentStage={progress.current_stage}
          overallProgress={progress.overall_progress_percent}
        />
      )}
    </Card>
  );
}