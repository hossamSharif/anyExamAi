import { createClient, RealtimeChannel } from '@supabase/supabase-js';
import { config } from '@/lib/config';
import { EventEmitter } from 'events';
import { ProgressNotification } from '@/types/stage-management';
import { ProcessingProgress } from '@/types/processing-progress';

class RealTimeProgressService extends EventEmitter {
  private supabase;
  private channels: Map<string, RealtimeChannel> = new Map();
  private reconnectAttempts: Map<string, number> = new Map();
  private maxReconnectAttempts = 5;
  private baseReconnectDelay = 1000; // 1 second

  constructor() {
    super();
    this.supabase = createClient(
      config.supabase.url,
      config.supabase.anonKey,
      {
        realtime: {
          params: {
            eventsPerSecond: 10,
          },
        },
      }
    );
  }

  // Subscribe to progress updates for a specific document
  async subscribeToDocument(documentId: string, userId: string, accessToken?: string): Promise<RealtimeChannel> {
    const channelName = `document-progress:${documentId}`;
    
    // Remove existing channel if it exists
    if (this.channels.has(channelName)) {
      await this.unsubscribeFromDocument(documentId);
    }

    const channel = this.supabase.channel(channelName, {
      config: {
        presence: {
          key: userId,
        },
      },
    });

    // Subscribe to database changes for this document
    channel
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'documents',
        filter: `id=eq.${documentId}`,
      }, (payload) => {
        this.handleDocumentUpdate(payload);
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public', 
        table: 'processing_stages',
        filter: `document_id=eq.${documentId}`,
      }, (payload) => {
        this.handleStageUpdate(payload);
      })
      .on('broadcast', { event: 'progress_update' }, (payload) => {
        this.handleProgressBroadcast(payload);
      })
      .on('broadcast', { event: 'error_notification' }, (payload) => {
        this.handleErrorBroadcast(payload);
      })
      .on('broadcast', { event: 'stage_transition' }, (payload) => {
        this.handleStageTransition(payload);
      });

    // Handle connection state changes
    channel.subscribe((status, error) => {
      console.log(`Channel ${channelName} status:`, status);
      
      if (status === 'SUBSCRIBED') {
        this.reconnectAttempts.set(channelName, 0);
        this.emit('connected', { documentId, channelName });
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.error(`Channel ${channelName} error:`, error);
        this.handleConnectionError(documentId, channelName, error);
      } else if (status === 'CLOSED') {
        this.emit('disconnected', { documentId, channelName });
        this.scheduleReconnect(documentId, channelName, userId, accessToken);
      }
    });

    this.channels.set(channelName, channel);
    return channel;
  }

  // Unsubscribe from document progress updates
  async unsubscribeFromDocument(documentId: string): Promise<void> {
    const channelName = `document-progress:${documentId}`;
    const channel = this.channels.get(channelName);
    
    if (channel) {
      await this.supabase.removeChannel(channel);
      this.channels.delete(channelName);
      this.reconnectAttempts.delete(channelName);
    }
  }

  // Broadcast progress update to all subscribers
  async broadcastProgressUpdate(documentId: string, progress: Partial<ProcessingProgress>): Promise<void> {
    const channelName = `document-progress:${documentId}`;
    const channel = this.channels.get(channelName);

    if (channel) {
      await channel.send({
        type: 'broadcast',
        event: 'progress_update',
        payload: {
          documentId,
          progress,
          timestamp: new Date().toISOString(),
        },
      });
    }
  }

  // Broadcast error notification
  async broadcastError(documentId: string, error: any): Promise<void> {
    const channelName = `document-progress:${documentId}`;
    const channel = this.channels.get(channelName);

    if (channel) {
      await channel.send({
        type: 'broadcast',
        event: 'error_notification',
        payload: {
          documentId,
          error: {
            message: error.message || String(error),
            code: error.code,
            stage: error.stage,
            timestamp: new Date().toISOString(),
          },
        },
      });
    }
  }

  // Broadcast stage transition
  async broadcastStageTransition(documentId: string, fromStage: string, toStage: string): Promise<void> {
    const channelName = `document-progress:${documentId}`;
    const channel = this.channels.get(channelName);

    if (channel) {
      await channel.send({
        type: 'broadcast',
        event: 'stage_transition',
        payload: {
          documentId,
          fromStage,
          toStage,
          timestamp: new Date().toISOString(),
        },
      });
    }
  }

  // Get connection status for a document
  getConnectionStatus(documentId: string): 'connected' | 'connecting' | 'disconnected' | 'error' {
    const channelName = `document-progress:${documentId}`;
    const channel = this.channels.get(channelName);
    
    if (!channel) return 'disconnected';
    
    // Channel state is private, so we'll track this ourselves
    return 'connected'; // Simplified for now
  }

  // Handle document table updates
  private handleDocumentUpdate(payload: any) {
    const { new: newDoc, old: oldDoc } = payload;
    
    this.emit('documentUpdate', {
      documentId: newDoc.id,
      changes: this.getDocumentChanges(oldDoc, newDoc),
      document: newDoc,
    });
  }

  // Handle processing_stages table updates  
  private handleStageUpdate(payload: any) {
    const { new: newStage, old: oldStage, eventType } = payload;
    
    this.emit('stageUpdate', {
      documentId: newStage?.document_id || oldStage?.document_id,
      eventType,
      stage: newStage,
      previousStage: oldStage,
    });
  }

  // Handle real-time progress broadcasts
  private handleProgressBroadcast(payload: any) {
    const { progress, documentId } = payload.payload;
    
    this.emit('progressUpdate', {
      documentId,
      progress,
      source: 'broadcast',
    });
  }

  // Handle error broadcasts
  private handleErrorBroadcast(payload: any) {
    const { error, documentId } = payload.payload;
    
    this.emit('error', {
      documentId,
      error,
      source: 'broadcast',
    });
  }

  // Handle stage transition broadcasts
  private handleStageTransition(payload: any) {
    const { documentId, fromStage, toStage } = payload.payload;
    
    this.emit('stageTransition', {
      documentId,
      fromStage,
      toStage,
      source: 'broadcast',
    });
  }

  // Handle connection errors with exponential backoff
  private handleConnectionError(documentId: string, channelName: string, error: any) {
    this.emit('connectionError', { documentId, channelName, error });
    
    const attempts = this.reconnectAttempts.get(channelName) || 0;
    if (attempts < this.maxReconnectAttempts) {
      this.scheduleReconnect(documentId, channelName);
    } else {
      this.emit('maxReconnectAttemptsReached', { documentId, channelName });
    }
  }

  // Schedule reconnection with exponential backoff
  private scheduleReconnect(documentId: string, channelName: string, userId?: string, accessToken?: string) {
    const attempts = this.reconnectAttempts.get(channelName) || 0;
    const delay = this.baseReconnectDelay * Math.pow(2, attempts);
    
    setTimeout(async () => {
      if (attempts < this.maxReconnectAttempts) {
        this.reconnectAttempts.set(channelName, attempts + 1);
        
        try {
          // Close existing channel
          const existingChannel = this.channels.get(channelName);
          if (existingChannel) {
            await this.supabase.removeChannel(existingChannel);
          }
          
          // Resubscribe
          if (userId) {
            await this.subscribeToDocument(documentId, userId, accessToken);
          }
        } catch (error) {
          console.error(`Reconnection attempt ${attempts + 1} failed:`, error);
          this.handleConnectionError(documentId, channelName, error);
        }
      }
    }, delay);
  }

  // Get differences between document states
  private getDocumentChanges(oldDoc: any, newDoc: any): Record<string, { from: any; to: any }> {
    const changes: Record<string, { from: any; to: any }> = {};
    
    const fieldsToTrack = [
      'processing_stage',
      'stage_progress_percent', 
      'processing_status',
      'estimated_completion_time',
      'processing_errors',
      'cancellation_requested',
    ];

    for (const field of fieldsToTrack) {
      if (oldDoc[field] !== newDoc[field]) {
        changes[field] = {
          from: oldDoc[field],
          to: newDoc[field],
        };
      }
    }

    return changes;
  }

  // Clean up all connections
  async cleanup(): Promise<void> {
    for (const [channelName, channel] of this.channels) {
      await this.supabase.removeChannel(channel);
    }
    
    this.channels.clear();
    this.reconnectAttempts.clear();
    this.removeAllListeners();
  }
}

// Export singleton instance
export const realTimeProgressService = new RealTimeProgressService();
export { RealTimeProgressService };