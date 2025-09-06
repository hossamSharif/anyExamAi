import { ContentChunkExtended } from '@/types/content-analysis';
import { logger } from '@/lib/monitoring/logger';
import { prisma } from '@/lib/prisma';
import { vectorRepository } from '@/lib/repositories/vector';
import crypto from 'crypto';

export interface DeduplicationPolicy {
  exactMatchEnabled: boolean;
  semanticSimilarityEnabled: boolean;
  semanticThreshold: number;
  hashingEnabled: boolean;
  userPreference: 'STRICT' | 'MODERATE' | 'LENIENT';
  autoRemoveDuplicates: boolean;
  reportDuplicates: boolean;
}

export interface DuplicateMatch {
  chunkId: string;
  duplicateChunkId: string;
  matchType: 'EXACT' | 'SEMANTIC' | 'HASH';
  similarity: number;
  confidence: number;
  contentText: string;
  duplicateContentText: string;
  recommendation: 'KEEP_ORIGINAL' | 'KEEP_DUPLICATE' | 'MERGE' | 'USER_REVIEW';
}

export interface DeduplicationResult {
  documentId: string;
  totalChunks: number;
  duplicatesFound: number;
  exactMatches: number;
  semanticMatches: number;
  hashMatches: number;
  duplicates: DuplicateMatch[];
  processingTimeMs: number;
  actionsPerformed: {
    removed: number;
    merged: number;
    flagged: number;
  };
}

export interface DeduplicationReport {
  documentId: string;
  userId?: string;
  duplicatesDetected: number;
  duplicatesResolved: number;
  duplicatesPending: number;
  reportDetails: DuplicateMatch[];
  createdAt: Date;
  lastUpdated: Date;
}

export class DeduplicationService {
  private static readonly DEFAULT_POLICY: DeduplicationPolicy = {
    exactMatchEnabled: true,
    semanticSimilarityEnabled: true,
    semanticThreshold: 0.95,
    hashingEnabled: true,
    userPreference: 'MODERATE',
    autoRemoveDuplicates: false,
    reportDuplicates: true
  };

  private policy: DeduplicationPolicy;

  constructor(policy?: Partial<DeduplicationPolicy>) {
    this.policy = {
      ...DeduplicationService.DEFAULT_POLICY,
      ...policy
    };
  }

  /**
   * Identifies similar content chunks using multiple deduplication strategies
   */
  async identifyDuplicates(
    chunks: ContentChunkExtended[],
    documentId?: string
  ): Promise<DeduplicationResult> {
    const startTime = Date.now();
    
    try {
      logger.info('Starting deduplication analysis', {
        chunkCount: chunks.length,
        documentId,
        policy: this.policy
      });

      const duplicates: DuplicateMatch[] = [];
      let exactMatches = 0;
      let semanticMatches = 0;
      let hashMatches = 0;

      // Step 1: Exact content matching
      if (this.policy.exactMatchEnabled) {
        const exactDuplicates = await this.findExactMatches(chunks);
        duplicates.push(...exactDuplicates);
        exactMatches = exactDuplicates.length;
      }

      // Step 2: Content hashing for near-exact matches
      if (this.policy.hashingEnabled) {
        const hashDuplicates = await this.findHashMatches(chunks);
        // Filter out already found exact matches
        const newHashDuplicates = hashDuplicates.filter(hd => 
          !duplicates.some(d => d.chunkId === hd.chunkId && d.duplicateChunkId === hd.duplicateChunkId)
        );
        duplicates.push(...newHashDuplicates);
        hashMatches = newHashDuplicates.length;
      }

      // Step 3: Semantic similarity using embeddings
      if (this.policy.semanticSimilarityEnabled) {
        const semanticDuplicates = await this.findSemanticMatches(chunks);
        // Filter out already found matches
        const newSemanticDuplicates = semanticDuplicates.filter(sd => 
          !duplicates.some(d => d.chunkId === sd.chunkId && d.duplicateChunkId === sd.duplicateChunkId)
        );
        duplicates.push(...newSemanticDuplicates);
        semanticMatches = newSemanticDuplicates.length;
      }

      // Step 4: Apply deduplication actions based on policy
      const actionsPerformed = await this.performDeduplicationActions(duplicates, documentId);

      // Step 5: Update deduplication hashes
      await this.updateDeduplicationHashes(chunks);

      const processingTimeMs = Date.now() - startTime;

      const result: DeduplicationResult = {
        documentId: documentId || 'batch',
        totalChunks: chunks.length,
        duplicatesFound: duplicates.length,
        exactMatches,
        semanticMatches,
        hashMatches,
        duplicates,
        processingTimeMs,
        actionsPerformed
      };

      logger.info('Deduplication analysis completed', {
        documentId: result.documentId,
        totalChunks: result.totalChunks,
        duplicatesFound: result.duplicatesFound,
        processingTimeMs: result.processingTimeMs
      });

      return result;
    } catch (error) {
      const processingTimeMs = Date.now() - startTime;
      logger.error('Deduplication analysis failed', {
        chunkCount: chunks.length,
        documentId,
        processingTimeMs,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw new Error(`Deduplication analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Finds exact content matches
   */
  private async findExactMatches(chunks: ContentChunkExtended[]): Promise<DuplicateMatch[]> {
    const duplicates: DuplicateMatch[] = [];
    const contentMap = new Map<string, ContentChunkExtended>();

    for (const chunk of chunks) {
      const normalizedContent = this.normalizeContent(chunk.content_text);
      
      if (contentMap.has(normalizedContent)) {
        const original = contentMap.get(normalizedContent)!;
        duplicates.push({
          chunkId: original.id,
          duplicateChunkId: chunk.id,
          matchType: 'EXACT',
          similarity: 1.0,
          confidence: 1.0,
          contentText: original.content_text,
          duplicateContentText: chunk.content_text,
          recommendation: this.getRecommendation(original, chunk, 'EXACT', 1.0)
        });
      } else {
        contentMap.set(normalizedContent, chunk);
      }
    }

    return duplicates;
  }

  /**
   * Finds hash-based matches for near-exact content
   */
  private async findHashMatches(chunks: ContentChunkExtended[]): Promise<DuplicateMatch[]> {
    const duplicates: DuplicateMatch[] = [];
    const hashMap = new Map<string, ContentChunkExtended>();

    for (const chunk of chunks) {
      const contentHash = this.generateContentHash(chunk.content_text);
      
      if (hashMap.has(contentHash)) {
        const original = hashMap.get(contentHash)!;
        const similarity = this.calculateTextSimilarity(original.content_text, chunk.content_text);
        
        if (similarity >= 0.9) { // High similarity threshold for hash matches
          duplicates.push({
            chunkId: original.id,
            duplicateChunkId: chunk.id,
            matchType: 'HASH',
            similarity,
            confidence: 0.9,
            contentText: original.content_text,
            duplicateContentText: chunk.content_text,
            recommendation: this.getRecommendation(original, chunk, 'HASH', similarity)
          });
        }
      } else {
        hashMap.set(contentHash, chunk);
      }
    }

    return duplicates;
  }

  /**
   * Finds semantic matches using embedding similarity
   */
  private async findSemanticMatches(chunks: ContentChunkExtended[]): Promise<DuplicateMatch[]> {
    const duplicates: DuplicateMatch[] = [];
    
    // Only process chunks that have embeddings
    const chunksWithEmbeddings = chunks.filter(chunk => chunk.embedding && chunk.embedding.length > 0);
    
    for (let i = 0; i < chunksWithEmbeddings.length; i++) {
      const chunk = chunksWithEmbeddings[i];
      
      try {
        // Find potential duplicates using vector similarity
        const potentialDuplicates = await vectorRepository.findPotentialDuplicates(
          chunk.id,
          this.policy.semanticThreshold
        );

        for (const duplicate of potentialDuplicates) {
          // Find the matching chunk in our input set
          const duplicateChunk = chunksWithEmbeddings.find(c => c.id === duplicate.id);
          
          if (duplicateChunk && duplicateChunk !== chunk) {
            duplicates.push({
              chunkId: chunk.id,
              duplicateChunkId: duplicateChunk.id,
              matchType: 'SEMANTIC',
              similarity: duplicate.similarity,
              confidence: Math.min(duplicate.similarity, 0.95), // Cap confidence at 95% for semantic matches
              contentText: chunk.content_text,
              duplicateContentText: duplicateChunk.content_text,
              recommendation: this.getRecommendation(chunk, duplicateChunk, 'SEMANTIC', duplicate.similarity)
            });
          }
        }
      } catch (error) {
        logger.warn('Failed to find semantic duplicates for chunk', {
          chunkId: chunk.id,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    return duplicates;
  }

  /**
   * Performs deduplication actions based on policy and recommendations
   */
  private async performDeduplicationActions(
    duplicates: DuplicateMatch[],
    documentId?: string
  ): Promise<{ removed: number; merged: number; flagged: number }> {
    let removed = 0;
    let merged = 0;
    let flagged = 0;

    if (!this.policy.autoRemoveDuplicates) {
      // Just flag all duplicates for user review
      flagged = duplicates.length;
      return { removed, merged, flagged };
    }

    for (const duplicate of duplicates) {
      try {
        switch (duplicate.recommendation) {
          case 'KEEP_ORIGINAL':
            if (duplicate.confidence >= 0.95) {
              await this.removeChunk(duplicate.duplicateChunkId);
              removed++;
            } else {
              await this.flagForReview(duplicate);
              flagged++;
            }
            break;

          case 'KEEP_DUPLICATE':
            if (duplicate.confidence >= 0.95) {
              await this.removeChunk(duplicate.chunkId);
              removed++;
            } else {
              await this.flagForReview(duplicate);
              flagged++;
            }
            break;

          case 'MERGE':
            await this.mergeChunks(duplicate.chunkId, duplicate.duplicateChunkId);
            merged++;
            break;

          case 'USER_REVIEW':
          default:
            await this.flagForReview(duplicate);
            flagged++;
            break;
        }
      } catch (error) {
        logger.error('Failed to perform deduplication action', {
          duplicate,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    return { removed, merged, flagged };
  }

  /**
   * Updates deduplication hashes for all chunks
   */
  private async updateDeduplicationHashes(chunks: ContentChunkExtended[]): Promise<void> {
    const updates = chunks.map(chunk => {
      const hash = this.generateContentHash(chunk.content_text);
      return prisma.content_chunks.update({
        where: { id: chunk.id },
        data: { deduplication_hash: hash }
      });
    });

    await prisma.$transaction(updates);
  }

  /**
   * Normalizes content for exact matching
   */
  private normalizeContent(content: string): string {
    return content
      .toLowerCase()
      .replace(/\s+/g, ' ') // Normalize whitespace
      .replace(/[^\w\s]/g, '') // Remove punctuation
      .trim();
  }

  /**
   * Generates a hash for content similarity detection
   */
  private generateContentHash(content: string): string {
    // Use a combination of length and normalized content hash
    const normalized = this.normalizeContent(content);
    const contentHash = crypto.createHash('md5').update(normalized).digest('hex');
    const lengthBucket = Math.floor(content.length / 50) * 50; // Group by length buckets
    
    return `${lengthBucket}_${contentHash.substring(0, 16)}`;
  }

  /**
   * Calculates text similarity using simple metrics
   */
  private calculateTextSimilarity(text1: string, text2: string): number {
    const norm1 = this.normalizeContent(text1);
    const norm2 = this.normalizeContent(text2);
    
    if (norm1 === norm2) return 1.0;
    
    // Simple Jaccard similarity
    const words1 = new Set(norm1.split(' '));
    const words2 = new Set(norm2.split(' '));
    
    const intersection = new Set([...words1].filter(x => words2.has(x)));
    const union = new Set([...words1, ...words2]);
    
    return intersection.size / union.size;
  }

  /**
   * Determines recommendation for duplicate handling
   */
  private getRecommendation(
    original: ContentChunkExtended,
    duplicate: ContentChunkExtended,
    matchType: 'EXACT' | 'SEMANTIC' | 'HASH',
    similarity: number
  ): DuplicateMatch['recommendation'] {
    // Policy-based decision making
    switch (this.policy.userPreference) {
      case 'STRICT':
        if (similarity >= 0.98) {
          return original.chunk_order < duplicate.chunk_order ? 'KEEP_ORIGINAL' : 'KEEP_DUPLICATE';
        }
        return 'USER_REVIEW';

      case 'MODERATE':
        if (similarity >= 0.95 && matchType === 'EXACT') {
          return original.chunk_order < duplicate.chunk_order ? 'KEEP_ORIGINAL' : 'KEEP_DUPLICATE';
        }
        if (similarity >= 0.98) {
          return original.token_count >= duplicate.token_count ? 'KEEP_ORIGINAL' : 'KEEP_DUPLICATE';
        }
        return 'USER_REVIEW';

      case 'LENIENT':
        if (similarity >= 0.9) {
          // Prefer chunk with more content or better quality
          const originalScore = (original.quality_score || 0.5) + (original.token_count / 1000);
          const duplicateScore = (duplicate.quality_score || 0.5) + (duplicate.token_count / 1000);
          
          return originalScore >= duplicateScore ? 'KEEP_ORIGINAL' : 'KEEP_DUPLICATE';
        }
        return 'USER_REVIEW';

      default:
        return 'USER_REVIEW';
    }
  }

  /**
   * Removes a duplicate chunk
   */
  private async removeChunk(chunkId: string): Promise<void> {
    await prisma.content_chunks.delete({
      where: { id: chunkId }
    });
  }

  /**
   * Merges two chunks (keeps first, appends content from second)
   */
  private async mergeChunks(keepChunkId: string, mergeChunkId: string): Promise<void> {
    const [keepChunk, mergeChunk] = await Promise.all([
      prisma.content_chunks.findUnique({ where: { id: keepChunkId } }),
      prisma.content_chunks.findUnique({ where: { id: mergeChunkId } })
    ]);

    if (!keepChunk || !mergeChunk) {
      throw new Error('Cannot merge: one or both chunks not found');
    }

    // Merge content
    const mergedContent = `${keepChunk.content_text}\n\n[MERGED FROM DUPLICATE]\n${mergeChunk.content_text}`;
    const mergedTokenCount = keepChunk.token_count + mergeChunk.token_count;

    await prisma.$transaction([
      prisma.content_chunks.update({
        where: { id: keepChunkId },
        data: {
          content_text: mergedContent,
          token_count: mergedTokenCount
        }
      }),
      prisma.content_chunks.delete({
        where: { id: mergeChunkId }
      })
    ]);
  }

  /**
   * Flags duplicate for manual review
   */
  private async flagForReview(duplicate: DuplicateMatch): Promise<void> {
    // Store duplicate relationship for review
    // In a real implementation, you might have a duplicates_pending table
    logger.info('Duplicate flagged for review', {
      chunkId: duplicate.chunkId,
      duplicateChunkId: duplicate.duplicateChunkId,
      matchType: duplicate.matchType,
      similarity: duplicate.similarity
    });
  }

  /**
   * Generates deduplication report for a document
   */
  async generateDeduplicationReport(documentId: string, userId?: string): Promise<DeduplicationReport> {
    try {
      // Get all chunks for the document
      const chunks = await vectorRepository.getContentChunks('document', documentId);
      
      // Find duplicates
      const deduplicationResult = await this.identifyDuplicates(chunks, documentId);
      
      const report: DeduplicationReport = {
        documentId,
        userId,
        duplicatesDetected: deduplicationResult.duplicatesFound,
        duplicatesResolved: deduplicationResult.actionsPerformed.removed + deduplicationResult.actionsPerformed.merged,
        duplicatesPending: deduplicationResult.actionsPerformed.flagged,
        reportDetails: deduplicationResult.duplicates,
        createdAt: new Date(),
        lastUpdated: new Date()
      };

      // Store report if configured to do so
      if (this.policy.reportDuplicates) {
        await this.storeDeduplicationReport(report);
      }

      return report;
    } catch (error) {
      logger.error('Failed to generate deduplication report', {
        documentId,
        userId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Stores deduplication report (simplified implementation)
   */
  private async storeDeduplicationReport(report: DeduplicationReport): Promise<void> {
    // In a real implementation, you'd store this in a dedicated table
    logger.info('Deduplication report generated', {
      documentId: report.documentId,
      duplicatesDetected: report.duplicatesDetected,
      duplicatesResolved: report.duplicatesResolved,
      duplicatesPending: report.duplicatesPending
    });
  }

  /**
   * Gets deduplication statistics for analysis
   */
  async getDeduplicationStatistics(documentId?: string): Promise<{
    totalChunksProcessed: number;
    duplicatesFound: number;
    exactMatches: number;
    semanticMatches: number;
    hashMatches: number;
    duplicatesRemoved: number;
    duplicatesPending: number;
    deduplicationRate: number;
  }> {
    // This is a simplified implementation
    // In practice, you'd query actual deduplication history
    
    const stats = {
      totalChunksProcessed: 0,
      duplicatesFound: 0,
      exactMatches: 0,
      semanticMatches: 0,
      hashMatches: 0,
      duplicatesRemoved: 0,
      duplicatesPending: 0,
      deduplicationRate: 0
    };

    try {
      if (documentId) {
        const chunks = await vectorRepository.getContentChunks('document', documentId);
        stats.totalChunksProcessed = chunks.length;
        
        // Quick analysis of existing deduplication hashes
        const hashGroups = new Map<string, number>();
        chunks.forEach(chunk => {
          if (chunk.deduplication_hash) {
            const count = hashGroups.get(chunk.deduplication_hash) || 0;
            hashGroups.set(chunk.deduplication_hash, count + 1);
          }
        });

        stats.duplicatesFound = Array.from(hashGroups.values()).filter(count => count > 1).length;
        stats.deduplicationRate = stats.totalChunksProcessed > 0 
          ? (stats.duplicatesFound / stats.totalChunksProcessed) * 100 
          : 0;
      }
    } catch (error) {
      logger.error('Failed to get deduplication statistics', {
        documentId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }

    return stats;
  }

  /**
   * Updates deduplication policy
   */
  updatePolicy(newPolicy: Partial<DeduplicationPolicy>): void {
    this.policy = {
      ...this.policy,
      ...newPolicy
    };
    
    logger.info('Deduplication policy updated', { policy: this.policy });
  }
}