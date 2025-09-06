'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { RefreshCw, Upload, FileText } from 'lucide-react';
import { ProcessingProgress } from './ProcessingProgress';
import { RecoveryDialog } from './RecoveryDialog';
import { useProgressRecovery } from '@/hooks/useProgressRecovery';

interface DocumentUploadPageProps {
  userId: string;
  sessionId?: string;
  onUploadComplete?: (documentId: string) => void;
  onError?: (error: string) => void;
}

export function DocumentUploadPage({
  userId,
  sessionId,
  onUploadComplete,
  onError
}: DocumentUploadPageProps) {
  const [currentDocumentId, setCurrentDocumentId] = useState<string | null>(null);
  const [showRecoveryDialog, setShowRecoveryDialog] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Use recovery hook
  const {
    recoverableSessions,
    isLoading: recoveryLoading,
    error: recoveryError,
    resumeSession,
    dismissSession,
    cleanupOldSessions
  } = useProgressRecovery(userId, {
    autoRecover: false,
    maxRecoverySessions: 10
  });

  // Show recovery dialog on mount if there are recoverable sessions
  useEffect(() => {
    if (recoverableSessions.length > 0 && !currentDocumentId) {
      setShowRecoveryDialog(true);
    }
  }, [recoverableSessions.length, currentDocumentId]);

  // Auto cleanup old sessions periodically
  useEffect(() => {
    const cleanup = () => {
      cleanupOldSessions();
    };

    // Clean up on mount and every hour
    cleanup();
    const interval = setInterval(cleanup, 60 * 60 * 1000); // 1 hour
    return () => clearInterval(interval);
  }, [cleanupOldSessions]);

  const handleFileUpload = async (file: File) => {
    try {
      setUploadError(null);
      
      // Create FormData for file upload
      const formData = new FormData();
      formData.append('file', file);
      formData.append('userId', userId);
      if (sessionId) formData.append('sessionId', sessionId);

      // Upload file (this would typically be a tRPC mutation)
      const response = await fetch('/api/documents/upload', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error('Upload failed');
      }

      const { documentId } = await response.json();
      setCurrentDocumentId(documentId);
      
    } catch (err: any) {
      console.error('Upload error:', err);
      setUploadError(err.message || 'Failed to upload document');
      onError?.(err.message || 'Failed to upload document');
    }
  };

  const handleResumeSession = async (documentId: string): Promise<boolean> => {
    try {
      const success = await resumeSession(documentId);
      if (success) {
        setCurrentDocumentId(documentId);
        setShowRecoveryDialog(false);
      }
      return success;
    } catch (err: any) {
      console.error('Resume error:', err);
      onError?.(err.message || 'Failed to resume session');
      return false;
    }
  };

  const handleDismissAllSessions = async () => {
    try {
      await Promise.all(
        recoverableSessions.map(session => dismissSession(session.documentId))
      );
      setShowRecoveryDialog(false);
    } catch (err: any) {
      console.error('Dismiss all error:', err);
    }
  };

  const handleProcessingComplete = () => {
    setCurrentDocumentId(null);
    onUploadComplete?.(currentDocumentId!);
  };

  const handleProcessingCancel = () => {
    setCurrentDocumentId(null);
  };

  const handleProcessingError = (error: string) => {
    onError?.(error);
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      {/* Recovery notification */}
      {recoverableSessions.length > 0 && !currentDocumentId && (
        <Alert className="border-blue-200 bg-blue-50">
          <RefreshCw className="h-4 w-4 text-blue-600" />
          <AlertDescription className="flex items-center justify-between">
            <span className="text-blue-800">
              You have {recoverableSessions.length} processing session{recoverableSessions.length !== 1 ? 's' : ''} that can be resumed.
            </span>
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setShowRecoveryDialog(true)}
              className="ml-4"
            >
              View Sessions
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Upload error */}
      {uploadError && (
        <Alert className="border-red-200 bg-red-50">
          <AlertDescription className="text-red-800">
            {uploadError}
          </AlertDescription>
        </Alert>
      )}

      {/* Recovery error */}
      {recoveryError && (
        <Alert className="border-red-200 bg-red-50">
          <AlertDescription className="text-red-800">
            Recovery Error: {recoveryError}
          </AlertDescription>
        </Alert>
      )}

      {/* Main content */}
      {currentDocumentId ? (
        <ProcessingProgress
          documentId={currentDocumentId}
          userId={userId}
          sessionId={sessionId}
          onComplete={handleProcessingComplete}
          onError={handleProcessingError}
          onCancel={handleProcessingCancel}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Upload className="w-6 h-6" />
              <span>Upload Document</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
              <FileText className="w-12 h-12 mx-auto mb-4 text-gray-400" />
              <h3 className="text-lg font-medium mb-2">Choose a document to upload</h3>
              <p className="text-gray-500 mb-4">
                Upload PDF, DOCX, or image files to generate practice exams
              </p>
              
              <input
                type="file"
                accept=".pdf,.docx,.doc,.png,.jpg,.jpeg"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                }}
                className="hidden"
                id="file-upload"
              />
              
              <label htmlFor="file-upload">
                <Button asChild className="cursor-pointer">
                  <span>Select File</span>
                </Button>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-gray-600">
              <div className="text-center">
                <h4 className="font-medium mb-2">Supported Formats</h4>
                <p>PDF, DOCX, DOC, PNG, JPG, JPEG</p>
              </div>
              <div className="text-center">
                <h4 className="font-medium mb-2">Max File Size</h4>
                <p>50MB per document</p>
              </div>
              <div className="text-center">
                <h4 className="font-medium mb-2">Processing Time</h4>
                <p>Usually 2-5 minutes</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recovery Dialog */}
      <RecoveryDialog
        isOpen={showRecoveryDialog}
        onClose={() => setShowRecoveryDialog(false)}
        sessions={recoverableSessions}
        isLoading={recoveryLoading}
        onResume={handleResumeSession}
        onDismiss={dismissSession}
        onDismissAll={handleDismissAllSessions}
      />
    </div>
  );
}