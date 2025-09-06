import { useState, useEffect, useCallback } from 'react';
import { ProcessingProgress } from '@/types/processing-progress';
import { ProgressPersistenceService, PersistedProgress } from '@/lib/services/processing/progress-persistence';
import { api } from '@/lib/trpc/client';

export interface RecoverableSession {
  documentId: string;
  filename: string;
  progress: ProcessingProgress;
  lastUpdated: Date;
  canResume: boolean;
}

export interface UseProgressRecoveryOptions {
  autoRecover?: boolean;
  maxRecoverySessions?: number;
  checkInterval?: number; // milliseconds
}

export function useProgressRecovery(
  userId: string,
  options: UseProgressRecoveryOptions = {}
) {
  const {
    autoRecover = false,
    maxRecoverySessions = 5,
    checkInterval = 30000 // 30 seconds
  } = options;

  const [recoverableSessions, setRecoverableSessions] = useState<RecoverableSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // tRPC mutations and queries
  const resumeProcessingMutation = api.progress.retryFailedProcessing.useMutation();

  // Load recoverable sessions
  const loadRecoverableSessions = useCallback(async () => {
    if (!userId) return;

    try {
      setIsLoading(true);
      setError(null);

      const persistedSessions = await ProgressPersistenceService.getRecoverableSessions(userId, {
        includeCompleted: false,
        includeErrors: true,
        maxAge: 24 // 24 hours
      });

      // Validate sessions and get document details
      const validSessions: RecoverableSession[] = [];
      
      for (const session of persistedSessions.slice(0, maxRecoverySessions)) {
        try {
          // Check if document still exists
          const documentExists = await checkDocumentExists(session.documentId);
          if (documentExists) {
            validSessions.push({
              documentId: session.documentId,
              filename: session.progress.stages.find(s => s.stage_name === 'PARSING')?.stage_metadata?.filename || 'Unknown Document',
              progress: session.progress,
              lastUpdated: session.lastUpdated,
              canResume: canResumeProcessing(session.progress)
            });
          } else {
            // Clean up stale session
            await ProgressPersistenceService.removeProgress(session.documentId);
          }
        } catch (err) {
          console.warn(`Failed to validate session ${session.documentId}:`, err);
        }
      }

      setRecoverableSessions(validSessions);
    } catch (err: any) {
      console.error('Failed to load recoverable sessions:', err);
      setError(err.message || 'Failed to load recovery sessions');
    } finally {
      setIsLoading(false);
    }
  }, [userId, maxRecoverySessions]);

  // Check if a document exists and is accessible
  const checkDocumentExists = async (documentId: string): Promise<boolean> => {
    try {
      // Use tRPC to check document existence
      const response = await api.progress.getProcessingProgress.query(documentId);
      return !!response;
    } catch {
      return false;
    }
  };

  // Check if processing can be resumed
  const canResumeProcessing = (progress: ProcessingProgress): boolean => {
    const status = progress.current_stage;
    const overallProgress = progress.overall_progress_percent;
    const hasErrors = progress.processing_errors.length > 0;

    // Can resume if processing was interrupted but not completed
    return overallProgress < 100 && !hasErrors && ['PARSING', 'EMBEDDING', 'ANALYSIS'].includes(status);
  };

  // Resume a specific session
  const resumeSession = useCallback(async (documentId: string): Promise<boolean> => {
    try {
      const success = await ProgressPersistenceService.resumeProcessing(documentId, userId);
      
      if (success) {
        // Remove from recoverable sessions
        setRecoverableSessions(prev => prev.filter(s => s.documentId !== documentId));
        
        // Use tRPC to retry the processing
        await resumeProcessingMutation.mutateAsync(documentId);
      }
      
      return success;
    } catch (err: any) {
      console.error(`Failed to resume session ${documentId}:`, err);
      setError(err.message || 'Failed to resume processing');
      return false;
    }
  }, [userId, resumeProcessingMutation]);

  // Dismiss a session (remove from recovery list)
  const dismissSession = useCallback(async (documentId: string): Promise<void> => {
    try {
      await ProgressPersistenceService.removeProgress(documentId);
      setRecoverableSessions(prev => prev.filter(s => s.documentId !== documentId));
    } catch (err: any) {
      console.warn(`Failed to dismiss session ${documentId}:`, err);
    }
  }, []);

  // Clean up old sessions
  const cleanupOldSessions = useCallback(async (): Promise<void> => {
    try {
      await ProgressPersistenceService.cleanupOldProgress(72); // 3 days
      await loadRecoverableSessions(); // Refresh the list
    } catch (err: any) {
      console.warn('Failed to cleanup old sessions:', err);
    }
  }, [loadRecoverableSessions]);

  // Auto-resume the most recent session if enabled
  const autoResumeLatest = useCallback(async (): Promise<string | null> => {
    if (!autoRecover || recoverableSessions.length === 0) return null;

    // Find the most recent resumable session
    const latestResumable = recoverableSessions
      .filter(s => s.canResume)
      .sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime())[0];

    if (latestResumable) {
      const success = await resumeSession(latestResumable.documentId);
      return success ? latestResumable.documentId : null;
    }

    return null;
  }, [autoRecover, recoverableSessions, resumeSession]);

  // Persist progress for a document
  const persistProgress = useCallback(async (
    documentId: string,
    progress: ProcessingProgress,
    sessionId?: string
  ): Promise<void> => {
    try {
      await ProgressPersistenceService.saveProgress(documentId, userId, progress, sessionId);
    } catch (err: any) {
      console.warn('Failed to persist progress:', err);
    }
  }, [userId]);

  // Load sessions on mount and periodically
  useEffect(() => {
    loadRecoverableSessions();

    // Set up periodic refresh
    const interval = setInterval(loadRecoverableSessions, checkInterval);
    return () => clearInterval(interval);
  }, [loadRecoverableSessions, checkInterval]);

  // Auto-resume on mount if enabled
  useEffect(() => {
    if (autoRecover && recoverableSessions.length > 0 && !isLoading) {
      autoResumeLatest();
    }
  }, [autoRecover, recoverableSessions.length, isLoading, autoResumeLatest]);

  // Clean up on window beforeunload
  useEffect(() => {
    const handleBeforeUnload = () => {
      // Clean up old sessions when leaving the app
      ProgressPersistenceService.cleanupOldProgress(24);
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  return {
    recoverableSessions,
    isLoading,
    error,
    resumeSession,
    dismissSession,
    cleanupOldSessions,
    persistProgress,
    autoResumeLatest,
    refresh: loadRecoverableSessions
  };
}