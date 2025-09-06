import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProcessingProgress } from '@/components/upload/ProcessingProgress';
import { api } from '@/lib/trpc/client';
import { ProcessingProgress as ProcessingProgressType } from '@/types/processing-progress';

// Mock tRPC
vi.mock('@/lib/trpc/client', () => ({
  api: {
    progress: {
      getProcessingProgress: {
        query: vi.fn()
      },
      cancelProcessing: {
        useMutation: vi.fn()
      }
    }
  }
}));

// Mock progress recovery hook
vi.mock('@/hooks/useProgressRecovery', () => ({
  useProgressRecovery: vi.fn(() => ({
    persistProgress: vi.fn()
  }))
}));

// Mock progress persistence service
vi.mock('@/lib/services/processing/progress-persistence', () => ({
  ProgressPersistenceService: {
    loadProgress: vi.fn(),
    removeProgress: vi.fn()
  }
}));

// Mock components
vi.mock('@/components/upload/StageIndicator', () => ({
  StageIndicator: ({ stage, isActive, isCompleted }: any) => (
    <div data-testid="stage-indicator">
      {stage.stage_name} - {isActive ? 'Active' : 'Inactive'} - {isCompleted ? 'Completed' : 'Pending'}
    </div>
  )
}));

vi.mock('@/components/upload/ErrorNotification', () => ({
  ErrorNotification: ({ error, onDismiss }: any) => (
    <div data-testid="error-notification">
      Error: {error}
      <button onClick={onDismiss}>Dismiss</button>
    </div>
  )
}));

vi.mock('@/components/upload/CancellationDialog', () => ({
  CancellationDialog: ({ isOpen, onClose, onConfirm }: any) => (
    isOpen ? (
      <div data-testid="cancellation-dialog">
        <button onClick={onClose}>Close</button>
        <button onClick={() => onConfirm('test reason')}>Confirm</button>
      </div>
    ) : null
  )
}));

const mockProgress: ProcessingProgressType = {
  document_id: 'doc-123',
  user_id: 'user-123',
  current_stage: 'EMBEDDING',
  overall_progress_percent: 60,
  stages: [
    {
      stage_name: 'PARSING',
      progress_percent: 100,
      stage_order: 1,
      started_at: new Date('2023-01-01T10:00:00Z'),
      completed_at: new Date('2023-01-01T10:01:00Z'),
      stage_metadata: { status: 'COMPLETED' },
      error_message: null,
      estimated_duration_seconds: 60
    },
    {
      stage_name: 'EMBEDDING',
      progress_percent: 60,
      stage_order: 2,
      started_at: new Date('2023-01-01T10:01:00Z'),
      completed_at: null,
      stage_metadata: { status: 'IN_PROGRESS' },
      error_message: null,
      estimated_duration_seconds: 120
    },
    {
      stage_name: 'ANALYSIS',
      progress_percent: 0,
      stage_order: 3,
      started_at: null,
      completed_at: null,
      stage_metadata: { status: 'PENDING' },
      error_message: null,
      estimated_duration_seconds: 90
    }
  ],
  estimated_completion_time: new Date('2023-01-01T10:05:00Z'),
  processing_errors: [],
  can_cancel: true
};

describe('ProcessingProgress', () => {
  const mockCancelMutation = {
    mutateAsync: vi.fn(),
    isLoading: false
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (api.progress.cancelProcessing.useMutation as any).mockReturnValue(mockCancelMutation);
  });

  it('should show loading state initially', () => {
    (api.progress.getProcessingProgress.query as any).mockImplementation(() => 
      new Promise(() => {}) // Never resolves
    );

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
      />
    );

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  it('should display progress information when loaded', async () => {
    (api.progress.getProcessingProgress.query as any).mockResolvedValue(mockProgress);

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Document Processing')).toBeInTheDocument();
    });

    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getAllByTestId('stage-indicator')).toHaveLength(3);
  });

  it('should show estimated completion time', async () => {
    (api.progress.getProcessingProgress.query as any).mockResolvedValue(mockProgress);

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/estimated completion/i)).toBeInTheDocument();
    });
  });

  it('should display error when processing fails', async () => {
    const errorProgress = {
      ...mockProgress,
      processing_errors: ['Processing failed due to invalid format']
    };

    (api.progress.getProcessingProgress.query as any).mockResolvedValue(errorProgress);

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('error-notification')).toBeInTheDocument();
      expect(screen.getByText(/Processing failed due to invalid format/)).toBeInTheDocument();
    });
  });

  it('should show cancel button when cancellation is allowed', async () => {
    (api.progress.getProcessingProgress.query as any).mockResolvedValue(mockProgress);

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/cancel processing/i)).toBeInTheDocument();
    });
  });

  it('should hide cancel button when cancellation is not allowed', async () => {
    const nonCancellableProgress = {
      ...mockProgress,
      can_cancel: false
    };

    (api.progress.getProcessingProgress.query as any).mockResolvedValue(nonCancellableProgress);

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Document Processing')).toBeInTheDocument();
    });

    expect(screen.queryByText(/cancel processing/i)).not.toBeInTheDocument();
  });

  it('should open cancellation dialog when cancel button is clicked', async () => {
    (api.progress.getProcessingProgress.query as any).mockResolvedValue(mockProgress);

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/cancel processing/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/cancel processing/i));

    expect(screen.getByTestId('cancellation-dialog')).toBeInTheDocument();
  });

  it('should handle cancellation confirmation', async () => {
    (api.progress.getProcessingProgress.query as any).mockResolvedValue(mockProgress);
    mockCancelMutation.mutateAsync.mockResolvedValue({ success: true, cleanupRequired: false });

    const onCancel = vi.fn();

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
        onCancel={onCancel}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/cancel processing/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/cancel processing/i));
    fireEvent.click(screen.getByText('Confirm'));

    await waitFor(() => {
      expect(mockCancelMutation.mutateAsync).toHaveBeenCalledWith({
        documentId: 'doc-123',
        reason: 'test reason',
        force: false
      });
    });

    expect(onCancel).toHaveBeenCalled();
  });

  it('should call onComplete when processing reaches 100%', async () => {
    const completedProgress = {
      ...mockProgress,
      overall_progress_percent: 100,
      current_stage: 'COMPLETED',
      stages: mockProgress.stages.map(stage => ({
        ...stage,
        progress_percent: 100,
        completed_at: new Date()
      }))
    };

    (api.progress.getProcessingProgress.query as any).mockResolvedValue(completedProgress);

    const onComplete = vi.fn();

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
        onComplete={onComplete}
      />
    );

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });
  });

  it('should call onError when processing has errors', async () => {
    const errorProgress = {
      ...mockProgress,
      processing_errors: ['File format not supported']
    };

    (api.progress.getProcessingProgress.query as any).mockResolvedValue(errorProgress);

    const onError = vi.fn();

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
        onError={onError}
      />
    );

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith('File format not supported');
    });
  });

  it('should handle cleanup status when cancellation requires cleanup', async () => {
    (api.progress.getProcessingProgress.query as any).mockResolvedValue(mockProgress);
    mockCancelMutation.mutateAsync.mockResolvedValue({ 
      success: true, 
      cleanupRequired: true 
    });

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/cancel processing/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/cancel processing/i));
    fireEvent.click(screen.getByText('Confirm'));

    await waitFor(() => {
      expect(mockCancelMutation.mutateAsync).toHaveBeenCalled();
    });

    // Should show cleanup message
    await waitFor(() => {
      expect(screen.getByText(/cleaning up/i)).toBeInTheDocument();
    });
  });

  it('should handle fetch errors gracefully', async () => {
    (api.progress.getProcessingProgress.query as any).mockRejectedValue(
      new Error('Network error')
    );

    render(
      <ProcessingProgress 
        documentId="doc-123" 
        userId="user-123"
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/network error/i)).toBeInTheDocument();
    });
  });
});