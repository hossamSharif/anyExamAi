import { ProcessingProgress } from '@/types/processing-progress';
import { prisma } from '@/lib/prisma';

export interface PersistedProgress {
  documentId: string;
  userId: string;
  progress: ProcessingProgress;
  lastUpdated: Date;
  sessionId?: string;
  browserFingerprint?: string;
}

export interface RecoveryOptions {
  includeCompleted?: boolean;
  includeErrors?: boolean;
  maxAge?: number; // hours
}

export class ProgressPersistenceService {
  private static readonly STORAGE_KEY = 'anyexam_progress';
  private static readonly SESSION_KEY = 'anyexam_session';
  
  // Save progress to both localStorage and database
  static async saveProgress(
    documentId: string, 
    userId: string, 
    progress: ProcessingProgress,
    sessionId?: string
  ): Promise<void> {
    const persistedData: PersistedProgress = {
      documentId,
      userId,
      progress,
      lastUpdated: new Date(),
      sessionId,
      browserFingerprint: this.getBrowserFingerprint()
    };

    // Save to localStorage for immediate recovery
    try {
      const existingData = this.getLocalStorageData();
      existingData[documentId] = persistedData;
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(existingData));
    } catch (error) {
      console.warn('Failed to save progress to localStorage:', error);
    }

    // Save to database for cross-device recovery
    try {
      await this.saveToDatabase(persistedData);
    } catch (error) {
      console.warn('Failed to save progress to database:', error);
    }
  }

  // Load progress from localStorage first, fallback to database
  static async loadProgress(
    documentId: string, 
    userId: string
  ): Promise<PersistedProgress | null> {
    // Try localStorage first for fastest recovery
    try {
      const localData = this.getLocalStorageData();
      if (localData[documentId] && localData[documentId].userId === userId) {
        const data = localData[documentId];
        // Check if data is not too old (24 hours)
        const ageHours = (Date.now() - new Date(data.lastUpdated).getTime()) / (1000 * 60 * 60);
        if (ageHours < 24) {
          return data;
        }
      }
    } catch (error) {
      console.warn('Failed to load progress from localStorage:', error);
    }

    // Fallback to database
    try {
      return await this.loadFromDatabase(documentId, userId);
    } catch (error) {
      console.warn('Failed to load progress from database:', error);
      return null;
    }
  }

  // Get all recoverable sessions for the user
  static async getRecoverableSessions(
    userId: string, 
    options: RecoveryOptions = {}
  ): Promise<PersistedProgress[]> {
    const { includeCompleted = false, includeErrors = true, maxAge = 48 } = options;
    
    // Combine localStorage and database data
    const allSessions: PersistedProgress[] = [];

    // Get from localStorage
    try {
      const localData = this.getLocalStorageData();
      Object.values(localData).forEach(session => {
        if (session.userId === userId) {
          const ageHours = (Date.now() - new Date(session.lastUpdated).getTime()) / (1000 * 60 * 60);
          if (ageHours <= maxAge) {
            allSessions.push(session);
          }
        }
      });
    } catch (error) {
      console.warn('Failed to get localStorage sessions:', error);
    }

    // Get from database
    try {
      const dbSessions = await this.getFromDatabase(userId, options);
      // Merge with local data, preferring newer timestamps
      dbSessions.forEach(dbSession => {
        const existingIndex = allSessions.findIndex(s => s.documentId === dbSession.documentId);
        if (existingIndex >= 0) {
          // Keep the newer one
          if (new Date(dbSession.lastUpdated) > new Date(allSessions[existingIndex].lastUpdated)) {
            allSessions[existingIndex] = dbSession;
          }
        } else {
          allSessions.push(dbSession);
        }
      });
    } catch (error) {
      console.warn('Failed to get database sessions:', error);
    }

    // Filter based on options
    return allSessions.filter(session => {
      const { progress } = session;
      
      if (!includeCompleted && progress.overall_progress_percent >= 100) {
        return false;
      }
      
      if (!includeErrors && progress.processing_errors.length > 0) {
        return false;
      }
      
      return true;
    });
  }

  // Resume processing for a document
  static async resumeProcessing(documentId: string, userId: string): Promise<boolean> {
    const persistedProgress = await this.loadProgress(documentId, userId);
    
    if (!persistedProgress) {
      return false;
    }

    try {
      // Check if document still exists and is in a resumable state
      const document = await prisma.documents.findFirst({
        where: { 
          id: documentId,
          user_id: userId
        },
        select: {
          processing_status: true,
          processing_stage: true
        }
      });

      if (!document) {
        // Clean up stale data
        await this.removeProgress(documentId);
        return false;
      }

      // Only resume if document is in a paused/interrupted state
      const resumableStates = ['PROCESSING', 'PAUSED', 'INTERRUPTED'];
      if (!resumableStates.includes(document.processing_status)) {
        return false;
      }

      // Update document heartbeat to indicate we're resuming
      await prisma.documents.update({
        where: { id: documentId },
        data: {
          last_heartbeat: new Date(),
          processing_status: 'PROCESSING'
        }
      });

      return true;
    } catch (error) {
      console.error('Failed to resume processing:', error);
      return false;
    }
  }

  // Remove progress data (cleanup)
  static async removeProgress(documentId: string): Promise<void> {
    // Remove from localStorage
    try {
      const localData = this.getLocalStorageData();
      delete localData[documentId];
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(localData));
    } catch (error) {
      console.warn('Failed to remove progress from localStorage:', error);
    }

    // Remove from database
    try {
      await prisma.$executeRaw`
        DELETE FROM processing_progress_cache 
        WHERE document_id = ${documentId}
      `;
    } catch (error) {
      // Table might not exist yet, ignore
      console.warn('Failed to remove progress from database:', error);
    }
  }

  // Clean up old progress data
  static async cleanupOldProgress(maxAgeHours = 72): Promise<void> {
    const cutoffDate = new Date(Date.now() - (maxAgeHours * 60 * 60 * 1000));

    // Clean localStorage
    try {
      const localData = this.getLocalStorageData();
      const cleaned: Record<string, PersistedProgress> = {};
      
      Object.entries(localData).forEach(([docId, data]) => {
        if (new Date(data.lastUpdated) > cutoffDate) {
          cleaned[docId] = data;
        }
      });
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(cleaned));
    } catch (error) {
      console.warn('Failed to clean localStorage:', error);
    }

    // Clean database
    try {
      await prisma.$executeRaw`
        DELETE FROM processing_progress_cache 
        WHERE last_updated < ${cutoffDate}
      `;
    } catch (error) {
      // Table might not exist yet, ignore
      console.warn('Failed to clean database progress cache:', error);
    }
  }

  // Generate a browser fingerprint for session tracking
  private static getBrowserFingerprint(): string {
    if (typeof window === 'undefined') return 'server';
    
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial';
      ctx.fillText('Browser fingerprint', 2, 2);
    }
    
    return btoa(JSON.stringify({
      userAgent: navigator.userAgent,
      language: navigator.language,
      platform: navigator.platform,
      cookieEnabled: navigator.cookieEnabled,
      screen: `${screen.width}x${screen.height}`,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      canvas: canvas.toDataURL()
    })).substring(0, 32);
  }

  // Get data from localStorage
  private static getLocalStorageData(): Record<string, PersistedProgress> {
    if (typeof window === 'undefined') return {};
    
    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  }

  // Save to database (with upsert)
  private static async saveToDatabase(data: PersistedProgress): Promise<void> {
    await prisma.$executeRaw`
      INSERT INTO processing_progress_cache (
        document_id, user_id, progress_data, session_id, 
        browser_fingerprint, last_updated, created_at
      ) VALUES (
        ${data.documentId}, ${data.userId}, ${JSON.stringify(data.progress)}, 
        ${data.sessionId || null}, ${data.browserFingerprint || null},
        ${data.lastUpdated}, ${data.lastUpdated}
      ) ON CONFLICT (document_id) 
      DO UPDATE SET
        progress_data = EXCLUDED.progress_data,
        session_id = EXCLUDED.session_id,
        browser_fingerprint = EXCLUDED.browser_fingerprint,
        last_updated = EXCLUDED.last_updated
    `;
  }

  // Load from database
  private static async loadFromDatabase(
    documentId: string, 
    userId: string
  ): Promise<PersistedProgress | null> {
    const result = await prisma.$queryRaw<any[]>`
      SELECT * FROM processing_progress_cache
      WHERE document_id = ${documentId} AND user_id = ${userId}
      ORDER BY last_updated DESC
      LIMIT 1
    `;

    if (result.length === 0) return null;

    const row = result[0];
    return {
      documentId: row.document_id,
      userId: row.user_id,
      progress: JSON.parse(row.progress_data),
      lastUpdated: row.last_updated,
      sessionId: row.session_id,
      browserFingerprint: row.browser_fingerprint
    };
  }

  // Get multiple sessions from database
  private static async getFromDatabase(
    userId: string, 
    options: RecoveryOptions
  ): Promise<PersistedProgress[]> {
    const maxAgeHours = options.maxAge || 48;
    const cutoffDate = new Date(Date.now() - (maxAgeHours * 60 * 60 * 1000));

    const results = await prisma.$queryRaw<any[]>`
      SELECT * FROM processing_progress_cache
      WHERE user_id = ${userId} 
        AND last_updated > ${cutoffDate}
      ORDER BY last_updated DESC
      LIMIT 50
    `;

    return results.map(row => ({
      documentId: row.document_id,
      userId: row.user_id,
      progress: JSON.parse(row.progress_data),
      lastUpdated: row.last_updated,
      sessionId: row.session_id,
      browserFingerprint: row.browser_fingerprint
    }));
  }
}