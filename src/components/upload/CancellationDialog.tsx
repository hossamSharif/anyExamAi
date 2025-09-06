'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertTriangle, Loader2, CheckCircle, XCircle } from 'lucide-react';
import { api } from '@/lib/trpc/client';

interface CancellationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason?: string, force?: boolean) => Promise<void> | void;
  documentId: string;
  currentStage: string;
  overallProgress: number;
}

export function CancellationDialog({
  isOpen,
  onClose,
  onConfirm,
  documentId,
  currentStage,
  overallProgress
}: CancellationDialogProps) {
  const [reason, setReason] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const [showForceOption, setShowForceOption] = useState(false);
  const [safetyCheck, setSafetyCheck] = useState<{
    safe: boolean;
    reason?: string;
    consequences: string[];
  } | null>(null);

  // Check cancellation safety when dialog opens
  const { data: safetyData } = api.progress.checkCancellationSafety.useQuery(
    {
      documentId,
      stage: currentStage as any,
      progress: overallProgress
    },
    { 
      enabled: isOpen && !!documentId && !!currentStage,
      refetchOnWindowFocus: false
    }
  );

  useEffect(() => {
    if (safetyData) {
      setSafetyCheck(safetyData);
      setShowForceOption(!safetyData.safe);
    }
  }, [safetyData]);

  const handleConfirm = async (force = false) => {
    setIsConfirming(true);
    try {
      await onConfirm(reason || undefined, force);
    } finally {
      setIsConfirming(false);
    }
  };

  const getStageDisplayName = (stage: string): string => {
    const displayNames: Record<string, string> = {
      'PARSING': 'Document Parsing',
      'EMBEDDING': 'Content Analysis',
      'ANALYSIS': 'Quality Assessment'
    };
    return displayNames[stage] || stage;
  };

  const getImpactMessage = (): string => {
    if (overallProgress < 25) {
      return 'Processing has just begun. Cancelling now will require starting over completely.';
    } else if (overallProgress < 75) {
      return 'Significant progress has been made. Cancelling now will lose this work and require restarting.';
    } else {
      return 'Processing is nearly complete. Cancelling now will waste the work already done.';
    }
  };

  const getTimeEstimate = (): string => {
    const remainingProgress = 100 - overallProgress;
    if (remainingProgress < 10) return 'less than 30 seconds';
    if (remainingProgress < 30) return '1-2 minutes';
    if (remainingProgress < 60) return '2-5 minutes';
    return '5-10 minutes';
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <AlertTriangle className="w-5 h-5 text-orange-500" />
            <span>Cancel Processing?</span>
          </DialogTitle>
          <DialogDescription className="space-y-3 text-sm">
            <div className="bg-orange-50 p-3 rounded-lg border border-orange-200">
              <p className="font-medium text-orange-800 mb-1">Current Status</p>
              <p className="text-orange-700">
                Currently processing: <strong>{getStageDisplayName(currentStage)}</strong>
              </p>
              <p className="text-orange-700">
                Overall progress: <strong>{overallProgress}%</strong>
              </p>
              <p className="text-orange-700">
                Estimated time remaining: <strong>{getTimeEstimate()}</strong>
              </p>
            </div>

            {safetyCheck && !safetyCheck.safe && (
              <Alert className="border-yellow-200 bg-yellow-50">
                <AlertTriangle className="h-4 w-4 text-yellow-600" />
                <AlertDescription className="text-yellow-800">
                  <p className="font-medium mb-2">⚠️ Not Recommended</p>
                  <p className="mb-2">{safetyCheck.reason}</p>
                  {safetyCheck.consequences.length > 0 && (
                    <div>
                      <p className="font-medium">Consequences:</p>
                      <ul className="list-disc list-inside ml-2">
                        {safetyCheck.consequences.map((consequence, idx) => (
                          <li key={idx} className="text-sm">{consequence}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </AlertDescription>
              </Alert>
            )}

            {safetyCheck && safetyCheck.safe && (
              <Alert className="border-green-200 bg-green-50">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <AlertDescription className="text-green-800">
                  <p className="font-medium">Safe to Cancel</p>
                  <p>Cancelling at this stage won't waste significant progress.</p>
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <p className="font-medium">Impact of Cancellation:</p>
              <p>{getImpactMessage()}</p>
            </div>

            <div className="bg-red-50 p-3 rounded-lg border border-red-200">
              <p className="text-red-800 font-medium mb-1">⚠️ What happens when you cancel:</p>
              <ul className="text-red-700 text-sm space-y-1 ml-4">
                <li>• All processing progress will be lost</li>
                <li>• The document will be marked as cancelled</li>
                <li>• You'll need to re-upload to try again</li>
                <li>• Any credits used will not be refunded</li>
              </ul>
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="cancellation-reason" className="text-sm font-medium">
              Reason for cancellation (optional)
            </Label>
            <Textarea
              id="cancellation-reason"
              placeholder="Help us improve by telling us why you're cancelling..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-[80px] text-sm"
            />
            <p className="text-xs text-gray-500">
              Your feedback helps us improve the processing experience.
            </p>
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row space-y-2 sm:space-y-0">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isConfirming}
            className="w-full sm:w-auto"
          >
            Keep Processing
          </Button>
          
          {safetyCheck && safetyCheck.safe ? (
            <Button
              variant="destructive"
              onClick={() => handleConfirm(false)}
              disabled={isConfirming}
              className="w-full sm:w-auto"
            >
              {isConfirming ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Cancelling...
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Cancel Safely
                </>
              )}
            </Button>
          ) : showForceOption ? (
            <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-2">
              <Button
                variant="destructive"
                onClick={() => handleConfirm(false)}
                disabled={isConfirming}
                className="w-full sm:w-auto"
              >
                {isConfirming ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Cancelling...
                  </>
                ) : (
                  'Cancel Anyway'
                )}
              </Button>
              <Button
                variant="destructive"
                onClick={() => handleConfirm(true)}
                disabled={isConfirming}
                className="w-full sm:w-auto bg-red-600 hover:bg-red-700"
              >
                {isConfirming ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Force Cancelling...
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 mr-2" />
                    Force Cancel
                  </>
                )}
              </Button>
            </div>
          ) : (
            <Button
              variant="destructive"
              onClick={() => handleConfirm(false)}
              disabled={isConfirming}
              className="w-full sm:w-auto"
            >
              {isConfirming ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Cancelling...
                </>
              ) : (
                'Cancel Processing'
              )}
            </Button>
          )}
        </DialogFooter>

        {overallProgress > 80 && (
          <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-blue-800 text-sm font-medium flex items-center">
              💡 Almost done! Consider waiting just a bit longer.
            </p>
            <p className="text-blue-700 text-sm mt-1">
              Your document is {overallProgress}% complete and should finish in {getTimeEstimate()}.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}