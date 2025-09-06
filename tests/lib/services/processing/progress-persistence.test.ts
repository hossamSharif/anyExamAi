import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ProgressPersistenceService } from '@/lib/services/processing/progress-persistence';
import { ProcessingProgress } from '@/types/processing-progress';
import { prisma } from '@/lib/prisma';

// Mock localStorage
const mockLocalStorage = {
  store: new Map<string, string>(),
  getItem: vi.fn((key: string) => mockLocalStorage.store.get(key) || null),
  setItem: vi.fn((key: string, value: string) => {
    mockLocalStorage.store.set(key, value);
  }),
  removeItem: vi.fn((key: string) => {
    mockLocalStorage.store.delete(key);
  }),
  clear: vi.fn(() => {
    mockLocalStorage.store.clear();
  })
};

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    documents: {
      findFirst: vi.fn(),
      update: vi.fn()
    }
  }
}));

// Mock DOM APIs
Object.defineProperty(global, 'localStorage', {
  value: mockLocalStorage,
  writable: true
});

Object.defineProperty(global, 'window', {
  value: {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  },
  writable: true
});

// Mock document.createElement for canvas fingerprinting
Object.defineProperty(global, 'document', {
  value: {
    createElement: vi.fn(() => ({
      getContext: vi.fn(() => ({
        textBaseline: '',
        font: '',
        fillText: vi.fn()
      })),
      toDataURL: vi.fn(() => 'mock-canvas-data')
    }))
  },
  writable: true
});

// Mock navigator
Object.defineProperty(global, 'navigator', {
  value: {
    userAgent: 'test-agent',
    language: 'en-US',
    platform: 'test-platform',
    cookieEnabled: true
  },
  writable: true
});

// Mock screen
Object.defineProperty(global, 'screen', {
  value: {
    width: 1920,
    height: 1080
  },
  writable: true
});

// Mock Intl
Object.defineProperty(global, 'Intl', {
  value: {
    DateTimeFormat: vi.fn(() => ({
      resolvedOptions: vi.fn(() => ({ timeZone: 'UTC' }))
    }))
  },
  writable: true
});

describe('ProgressPersistenceService', () => {
  const mockProgress: ProcessingProgress = {
    document_id: 'doc-123',
    user_id: 'user-123',
    current_stage: 'EMBEDDING',
    overall_progress_percent: 60,
    stages: [
      {
        stage_name: 'PARSING',
        progress_percent: 100,
        stage_order: 1,
        started_at: new Date(),
        completed_at: new Date(),
        stage_metadata: { status: 'COMPLETED' },
        error_message: null,
        estimated_duration_seconds: 60
      }
    ],
    estimated_completion_time: new Date(Date.now() + 300000),
    processing_errors: [],
    can_cancel: true
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockLocalStorage.store.clear();
  });

  afterEach(() => {
    mockLocalStorage.store.clear();
  });

  describe('saveProgress', () => {
    it('should save progress to localStorage', async () => {
      await ProgressPersistenceService.saveProgress(
        'doc-123',
        'user-123',
        mockProgress,
        'session-123'
      );

      const stored = mockLocalStorage.getItem('anyexam_progress');
      expect(stored).toBeDefined();
      
      const parsed = JSON.parse(stored!);
      expect(parsed['doc-123']).toBeDefined();
      expect(parsed['doc-123'].documentId).toBe('doc-123');
      expect(parsed['doc-123'].userId).toBe('user-123');
      expect(parsed['doc-123'].sessionId).toBe('session-123');
    });

    it('should save progress to database', async () => {
      (prisma.$executeRaw as any).mockResolvedValue(undefined);

      await ProgressPersistenceService.saveProgress(
        'doc-123',
        'user-123',
        mockProgress
      );

      expect(prisma.$executeRaw).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO processing_progress_cache')
      );
    });

    it('should handle localStorage errors gracefully', async () => {
      mockLocalStorage.setItem.mockImplementation(() => {
        throw new Error('Storage full');
      });

      // Should not throw error
      await expect(
        ProgressPersistenceService.saveProgress('doc-123', 'user-123', mockProgress)
      ).resolves.toBeUndefined();
    });
  });

  describe('loadProgress', () => {
    it('should load from localStorage first', async () => {
      const persistedData = {
        documentId: 'doc-123',
        userId: 'user-123',
        progress: mockProgress,
        lastUpdated: new Date(),
        sessionId: 'session-123'
      };

      mockLocalStorage.store.set('anyexam_progress', JSON.stringify({
        'doc-123': persistedData
      }));

      const result = await ProgressPersistenceService.loadProgress('doc-123', 'user-123');

      expect(result).toBeDefined();
      expect(result!.documentId).toBe('doc-123');
      expect(result!.progress).toEqual(mockProgress);
    });

    it('should fallback to database if localStorage fails', async () => {
      mockLocalStorage.getItem.mockImplementation(() => {
        throw new Error('Storage error');
      });

      (prisma.$queryRaw as any).mockResolvedValue([{
        document_id: 'doc-123',
        user_id: 'user-123',
        progress_data: JSON.stringify(mockProgress),
        last_updated: new Date(),
        session_id: 'session-123'
      }]);

      const result = await ProgressPersistenceService.loadProgress('doc-123', 'user-123');

      expect(result).toBeDefined();
      expect(result!.documentId).toBe('doc-123');
    });

    it('should return null if no data found', async () => {
      (prisma.$queryRaw as any).mockResolvedValue([]);

      const result = await ProgressPersistenceService.loadProgress('invalid-doc', 'user-123');

      expect(result).toBeNull();
    });

    it('should ignore old localStorage data', async () => {
      const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000); // 25 hours ago
      const persistedData = {
        documentId: 'doc-123',
        userId: 'user-123',
        progress: mockProgress,
        lastUpdated: oldDate,
        sessionId: 'session-123'
      };

      mockLocalStorage.store.set('anyexam_progress', JSON.stringify({
        'doc-123': persistedData
      }));

      (prisma.$queryRaw as any).mockResolvedValue([]);

      const result = await ProgressPersistenceService.loadProgress('doc-123', 'user-123');

      expect(result).toBeNull();
    });
  });

  describe('getRecoverableSessions', () => {
    it('should return sessions from both localStorage and database', async () => {
      // Mock localStorage data
      const localData = {
        documentId: 'doc-local',
        userId: 'user-123',
        progress: { ...mockProgress, document_id: 'doc-local' },
        lastUpdated: new Date(),
        sessionId: 'local-session'
      };

      mockLocalStorage.store.set('anyexam_progress', JSON.stringify({
        'doc-local': localData
      }));

      // Mock database data
      (prisma.$queryRaw as any).mockResolvedValue([{
        document_id: 'doc-db',
        user_id: 'user-123',
        progress_data: JSON.stringify({ ...mockProgress, document_id: 'doc-db' }),
        last_updated: new Date(),
        session_id: 'db-session'
      }]);

      const sessions = await ProgressPersistenceService.getRecoverableSessions('user-123');

      expect(sessions).toHaveLength(2);
      expect(sessions.some(s => s.documentId === 'doc-local')).toBe(true);
      expect(sessions.some(s => s.documentId === 'doc-db')).toBe(true);
    });

    it('should filter out completed sessions when not included', async () => {
      const completedProgress = {
        ...mockProgress,
        overall_progress_percent: 100,
        current_stage: 'COMPLETED'
      };

      mockLocalStorage.store.set('anyexam_progress', JSON.stringify({
        'doc-completed': {
          documentId: 'doc-completed',
          userId: 'user-123',
          progress: completedProgress,
          lastUpdated: new Date()
        }
      }));

      (prisma.$queryRaw as any).mockResolvedValue([]);

      const sessions = await ProgressPersistenceService.getRecoverableSessions('user-123', {
        includeCompleted: false
      });

      expect(sessions).toHaveLength(0);
    });

    it('should prefer newer timestamps when merging data', async () => {
      const olderDate = new Date(Date.now() - 1000);
      const newerDate = new Date();

      // Local data (older)
      mockLocalStorage.store.set('anyexam_progress', JSON.stringify({
        'doc-123': {
          documentId: 'doc-123',
          userId: 'user-123',
          progress: { ...mockProgress, overall_progress_percent: 30 },
          lastUpdated: olderDate,
          sessionId: 'old-session'
        }
      }));

      // Database data (newer)
      (prisma.$queryRaw as any).mockResolvedValue([{
        document_id: 'doc-123',
        user_id: 'user-123',
        progress_data: JSON.stringify({ ...mockProgress, overall_progress_percent: 60 }),
        last_updated: newerDate,
        session_id: 'new-session'
      }]);

      const sessions = await ProgressPersistenceService.getRecoverableSessions('user-123');

      expect(sessions).toHaveLength(1);
      expect(sessions[0].progress.overall_progress_percent).toBe(60);
    });
  });

  describe('resumeProcessing', () => {
    it('should resume processing for valid document', async () => {
      // Mock persisted progress
      mockLocalStorage.store.set('anyexam_progress', JSON.stringify({
        'doc-123': {
          documentId: 'doc-123',
          userId: 'user-123',
          progress: mockProgress,
          lastUpdated: new Date()
        }
      }));

      // Mock document exists and is resumable
      (prisma.documents.findFirst as any).mockResolvedValue({
        processing_status: 'PROCESSING',
        processing_stage: 'EMBEDDING'
      });

      (prisma.documents.update as any).mockResolvedValue(undefined);

      const result = await ProgressPersistenceService.resumeProcessing('doc-123', 'user-123');

      expect(result).toBe(true);
      expect(prisma.documents.update).toHaveBeenCalledWith({
        where: { id: 'doc-123' },
        data: {
          last_heartbeat: expect.any(Date),
          processing_status: 'PROCESSING'
        }
      });
    });

    it('should fail for non-existent document', async () => {
      (prisma.documents.findFirst as any).mockResolvedValue(null);

      const result = await ProgressPersistenceService.resumeProcessing('invalid-doc', 'user-123');

      expect(result).toBe(false);
    });

    it('should fail for non-resumable document status', async () => {
      (prisma.documents.findFirst as any).mockResolvedValue({
        processing_status: 'COMPLETED',
        processing_stage: 'COMPLETED'
      });

      const result = await ProgressPersistenceService.resumeProcessing('doc-123', 'user-123');

      expect(result).toBe(false);
    });
  });

  describe('removeProgress', () => {
    it('should remove progress from both localStorage and database', async () => {
      // Setup localStorage data
      mockLocalStorage.store.set('anyexam_progress', JSON.stringify({
        'doc-123': { documentId: 'doc-123' },
        'doc-456': { documentId: 'doc-456' }
      }));

      (prisma.$executeRaw as any).mockResolvedValue(undefined);

      await ProgressPersistenceService.removeProgress('doc-123');

      const remaining = mockLocalStorage.getItem('anyexam_progress');
      const parsed = JSON.parse(remaining!);
      expect(parsed['doc-123']).toBeUndefined();
      expect(parsed['doc-456']).toBeDefined();

      expect(prisma.$executeRaw).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM processing_progress_cache')
      );
    });
  });

  describe('cleanupOldProgress', () => {
    it('should remove old progress data', async () => {
      const oldDate = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000); // 4 days ago
      const recentDate = new Date();

      // Setup test data
      mockLocalStorage.store.set('anyexam_progress', JSON.stringify({
        'doc-old': {
          documentId: 'doc-old',
          lastUpdated: oldDate
        },
        'doc-recent': {
          documentId: 'doc-recent',
          lastUpdated: recentDate
        }
      }));

      (prisma.$executeRaw as any).mockResolvedValue(undefined);

      await ProgressPersistenceService.cleanupOldProgress(72); // 3 days

      const remaining = mockLocalStorage.getItem('anyexam_progress');
      const parsed = JSON.parse(remaining!);
      expect(parsed['doc-old']).toBeUndefined();
      expect(parsed['doc-recent']).toBeDefined();

      expect(prisma.$executeRaw).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM processing_progress_cache')
      );
    });
  });
});