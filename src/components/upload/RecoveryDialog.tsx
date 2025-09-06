'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';
import { 
  FileText, 
  Clock, 
  AlertCircle, 
  RefreshCw, 
  X, 
  CheckCircle,
  Loader2 
} from 'lucide-react';
import { RecoverableSession } from '@/hooks/useProgressRecovery';

interface RecoveryDialogProps {
  isOpen: boolean;
  onClose: () => void;
  sessions: RecoverableSession[];
  isLoading?: boolean;
  onResume: (documentId: string) => Promise<boolean>;
  onDismiss: (documentId: string) => Promise<void>;
  onDismissAll?: () => Promise<void>;
}

export function RecoveryDialog({
  isOpen,
  onClose,
  sessions,
  isLoading = false,
  onResume,
  onDismiss,
  onDismissAll
}: RecoveryDialogProps) {
  const [resumingIds, setResumingIds] = useState<Set<string>>(new Set());
  const [dismissingIds, setDismissingIds] = useState<Set<string>>(new Set());

  const formatTimeAgo = (date: Date): string => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const getProgressColor = (progress: number): string => {
    if (progress < 25) return 'bg-red-500';
    if (progress < 50) return 'bg-yellow-500';
    if (progress < 75) return 'bg-blue-500';
    return 'bg-green-500';
  };

  const getStageDisplayName = (stage: string): string => {
    const displayNames: Record<string, string> = {
      'PARSING': 'Document Parsing',
      'EMBEDDING': 'Content Analysis',
      'ANALYSIS': 'Quality Assessment',
      'COMPLETED': 'Completed'
    };
    return displayNames[stage] || stage;
  };

  const handleResume = async (documentId: string) => {
    setResumingIds(prev => new Set(prev).add(documentId));
    try {
      const success = await onResume(documentId);
      if (success) {
        // Session will be removed from the list by the parent component
      }
    } finally {
      setResumingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(documentId);
        return newSet;
      });
    }
  };

  const handleDismiss = async (documentId: string) => {
    setDismissingIds(prev => new Set(prev).add(documentId));
    try {
      await onDismiss(documentId);
    } finally {
      setDismissingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(documentId);
        return newSet;
      });
    }
  };

  const handleDismissAll = async () => {
    if (onDismissAll) {
      await onDismissAll();
    } else {
      // Dismiss all sessions individually
      await Promise.all(sessions.map(session => handleDismiss(session.documentId)));
    }
  };

  if (isLoading) {
    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Loading Recovery Sessions...</DialogTitle>
          </DialogHeader>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <RefreshCw className="w-5 h-5 text-blue-500" />
            <span>Resume Processing</span>
          </DialogTitle>
          <DialogDescription>
            We found {sessions.length} processing session{sessions.length !== 1 ? 's' : ''} that can be resumed.
          </DialogDescription>
        </DialogHeader>

        {sessions.length === 0 ? (
          <div className="py-8 text-center text-gray-500">
            <FileText className="w-12 h-12 mx-auto mb-4 text-gray-300" />
            <p>No recoverable processing sessions found.</p>
            <p className="text-sm mt-2">Start a new document upload to begin processing.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <Alert className="border-blue-200 bg-blue-50">
              <AlertCircle className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-blue-800">
                These documents were being processed when your session was interrupted. 
                You can resume processing from where it left off or dismiss them to start fresh.
              </AlertDescription>
            </Alert>

            <div className="space-y-3">
              {sessions.map((session) => (
                <Card key={session.documentId} className="border">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between space-x-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2 mb-2">
                          <FileText className="w-4 h-4 text-gray-500 flex-shrink-0" />
                          <h3 className="font-medium truncate" title={session.filename}>
                            {session.filename}
                          </h3>
                          {session.canResume && (
                            <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
                          )}
                        </div>
                        
                        <div className="space-y-2">
                          <div className="flex items-center text-sm text-gray-600">
                            <Clock className="w-3 h-3 mr-1" />
                            Last activity: {formatTimeAgo(session.lastUpdated)}
                          </div>
                          
                          <div className="flex items-center space-x-2">
                            <span className="text-xs text-gray-500 min-w-0">
                              {getStageDisplayName(session.progress.current_stage)}
                            </span>
                            <div className="flex-1 bg-gray-200 rounded-full h-2">
                              <div 
                                className={`h-2 rounded-full transition-all ${getProgressColor(session.progress.overall_progress_percent)}`}
                                style={{ width: `${session.progress.overall_progress_percent}%` }}
                              />
                            </div>
                            <span className="text-xs font-medium min-w-0">
                              {session.progress.overall_progress_percent}%
                            </span>
                          </div>

                          {session.progress.processing_errors.length > 0 && (
                            <div className="flex items-center text-xs text-red-600">
                              <AlertCircle className="w-3 h-3 mr-1" />
                              {session.progress.processing_errors.length} error{session.progress.processing_errors.length !== 1 ? 's' : ''}
                            </div>
                          )}
                        </div>
                      </div>
                      
                      <div className="flex flex-col space-y-2">
                        {session.canResume && (
                          <Button
                            size="sm"
                            onClick={() => handleResume(session.documentId)}
                            disabled={resumingIds.has(session.documentId)}
                            className="w-20"
                          >
                            {resumingIds.has(session.documentId) ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              'Resume'
                            )}
                          </Button>
                        )}
                        
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDismiss(session.documentId)}
                          disabled={dismissingIds.has(session.documentId)}
                          className="w-20"
                        >
                          {dismissingIds.has(session.documentId) ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <X className="w-3 h-3" />
                          )}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        <DialogFooter className="flex-col sm:flex-row space-y-2 sm:space-y-0">
          <Button
            variant="outline"
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            Close
          </Button>
          
          {sessions.length > 0 && (
            <Button
              variant="ghost"
              onClick={handleDismissAll}
              className="w-full sm:w-auto text-gray-600 hover:text-gray-800"
            >
              <X className="w-4 h-4 mr-2" />
              Dismiss All
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}