import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/monitoring/logger';

export interface SimilaritySearchResult {
  id: string;
  sourceType: string;
  sourceId: string;
  contentText: string;
  similarity: number;
  tokenCount: number;
  chunkOrder: number;
  qualityScore?: number;
  contentType?: string;
  batchId?: string;
}

export interface SearchOptions {
  threshold?: number;
  limit?: number;
  sourceType?: string;
}

export class VectorRepository {
  /**
   * Performs vector similarity search using pgvector cosine distance
   * @param queryEmbedding - The query embedding vector
   * @param options - Search options including threshold, limit, and source type filter
   * @returns Array of similar content chunks with similarity scores
   */
  async searchSimilarContent(
    queryEmbedding: number[],
    options: SearchOptions = {}
  ): Promise<SimilaritySearchResult[]> {
    // Input validation for security
    if (!Array.isArray(queryEmbedding) || queryEmbedding.length !== 1536) {
      throw new Error('Invalid embedding vector: must be array of 1536 numbers');
    }
    
    const { threshold = 0.7, limit = 10, sourceType } = options;
    
    // Validate parameters
    if (threshold < 0 || threshold > 1) {
      throw new Error('Threshold must be between 0 and 1');
    }
    if (limit <= 0 || limit > 100) {
      throw new Error('Limit must be between 1 and 100');
    }
    if (sourceType && !['document', 'curated_content'].includes(sourceType)) {
      throw new Error('Source type must be either "document" or "curated_content"');
    }

    // Convert embedding array to pgvector format
    const embeddingString = `[${queryEmbedding.join(',')}]`;

    // Use parameterized queries to prevent SQL injection
    let results;
    if (sourceType) {
      results = await prisma.$queryRaw`
        SELECT 
          id,
          source_type as "sourceType",
          COALESCE(document_id, curated_content_id) as "sourceId",
          content_text as "contentText",
          (1 - (embedding <=> ${embeddingString}::vector)) as similarity,
          token_count as "tokenCount",
          chunk_order as "chunkOrder"
        FROM content_chunks
        WHERE source_type = ${sourceType} 
          AND (1 - (embedding <=> ${embeddingString}::vector)) >= ${threshold}
        ORDER BY embedding <=> ${embeddingString}::vector
        LIMIT ${limit}
      `;
    } else {
      results = await prisma.$queryRaw`
        SELECT 
          id,
          source_type as "sourceType",
          COALESCE(document_id, curated_content_id) as "sourceId",
          content_text as "contentText",
          (1 - (embedding <=> ${embeddingString}::vector)) as similarity,
          token_count as "tokenCount",
          chunk_order as "chunkOrder"
        FROM content_chunks
        WHERE (1 - (embedding <=> ${embeddingString}::vector)) >= ${threshold}
        ORDER BY embedding <=> ${embeddingString}::vector
        LIMIT ${limit}
      `;
    }
    
    return results as SimilaritySearchResult[];
  }

  /**
   * Stores content chunk with embedding
   * @param data - Content chunk data including embedding
   */
  async storeContentChunk(data: {
    sourceType: string;
    documentId?: string;
    curatedContentId?: string;
    contentText: string;
    embedding: number[];
    chunkOrder: number;
    tokenCount: number;
  }) {
    // Use raw query to handle vector type properly
    const embeddingString = `[${data.embedding.join(',')}]`;
    
    const query = `
      INSERT INTO content_chunks (id, source_type, document_id, curated_content_id, content_text, embedding, chunk_order, token_count, created_at)
      VALUES ($1, $2, $3, $4, $5, $6::vector, $7, $8, NOW())
      RETURNING *
    `;
    
    const result = await prisma.$queryRawUnsafe(
      query,
      crypto.randomUUID(),
      data.sourceType,
      data.documentId,
      data.curatedContentId,
      data.contentText,
      embeddingString,
      data.chunkOrder,
      data.tokenCount
    );
    
    return result;
  }

  /**
   * Stores curated content with embedding
   * @param data - Curated content data including embedding
   */
  async storeCuratedContent(data: {
    subject: string;
    topic: string;
    title: string;
    contentText: string;
    sourceAttribution: string;
    difficultyLevel: string;
    embedding: number[];
    chunkIndex: number;
  }) {
    // Use raw query to handle vector type properly
    const embeddingString = `[${data.embedding.join(',')}]`;
    
    const query = `
      INSERT INTO curated_content (id, subject, topic, title, content_text, source_attribution, difficulty_level, embedding, chunk_index, created_at, last_updated)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::vector, $9, NOW(), NOW())
      RETURNING *
    `;
    
    const result = await prisma.$queryRawUnsafe(
      query,
      crypto.randomUUID(),
      data.subject,
      data.topic,
      data.title,
      data.contentText,
      data.sourceAttribution,
      data.difficultyLevel,
      embeddingString,
      data.chunkIndex
    );
    
    return result;
  }

  /**
   * Updates document processing status and chunk count
   * @param documentId - Document ID to update
   * @param data - Update data
   */
  async updateDocumentProcessing(
    documentId: string,
    data: {
      processingStatus?: string;
      contentChunks?: number;
      processingStartedAt?: Date;
      processingCompletedAt?: Date;
      errorMessage?: string;
    }
  ) {
    return await prisma.documents.update({
      where: { id: documentId },
      data: {
        processing_status: data.processingStatus,
        content_chunks: data.contentChunks,
        processing_started_at: data.processingStartedAt,
        processing_completed_at: data.processingCompletedAt,
        error_message: data.errorMessage,
      },
    });
  }

  /**
   * Gets content chunks for a specific source
   * @param sourceType - Type of source (document or curated_content)
   * @param sourceId - ID of the source
   */
  async getContentChunks(sourceType: string, sourceId: string) {
    if (sourceType === 'document') {
      return await prisma.content_chunks.findMany({
        where: { 
          source_type: sourceType,
          document_id: sourceId 
        },
        orderBy: { chunk_order: 'asc' },
      });
    } else {
      return await prisma.content_chunks.findMany({
        where: { 
          source_type: sourceType,
          curated_content_id: sourceId 
        },
        orderBy: { chunk_order: 'asc' },
      });
    }
  }

  /**
   * Performs hybrid search combining vector similarity and text search
   * @param queryEmbedding - The query embedding vector
   * @param queryText - Text query for keyword matching
   * @param options - Search options
   */
  async hybridSearch(
    queryEmbedding: number[],
    queryText: string,
    options: SearchOptions = {}
  ): Promise<SimilaritySearchResult[]> {
    // Input validation for security
    if (!Array.isArray(queryEmbedding) || queryEmbedding.length !== 1536) {
      throw new Error('Invalid embedding vector: must be array of 1536 numbers');
    }
    if (typeof queryText !== 'string' || queryText.length > 1000) {
      throw new Error('Query text must be a string with max 1000 characters');
    }
    
    const { threshold = 0.7, limit = 10, sourceType } = options;
    
    // Validate parameters
    if (threshold < 0 || threshold > 1) {
      throw new Error('Threshold must be between 0 and 1');
    }
    if (limit <= 0 || limit > 100) {
      throw new Error('Limit must be between 1 and 100');
    }
    if (sourceType && !['document', 'curated_content'].includes(sourceType)) {
      throw new Error('Source type must be either "document" or "curated_content"');
    }
    const embeddingString = `[${queryEmbedding.join(',')}]`;

    // Use parameterized queries to prevent SQL injection
    let results;
    if (sourceType) {
      results = await prisma.$queryRaw`
        SELECT 
          id,
          source_type as "sourceType",
          COALESCE(document_id, curated_content_id) as "sourceId",
          content_text as "contentText",
          (1 - (embedding <=> ${embeddingString}::vector)) as similarity,
          token_count as "tokenCount",
          chunk_order as "chunkOrder"
        FROM content_chunks
        WHERE source_type = ${sourceType}
          AND (1 - (embedding <=> ${embeddingString}::vector)) >= ${threshold}
          AND content_text ILIKE ${`%${queryText}%`}
        ORDER BY 
          (1 - (embedding <=> ${embeddingString}::vector)) DESC,
          CASE WHEN content_text ILIKE ${`%${queryText}%`} THEN 1 ELSE 0 END DESC
        LIMIT ${limit}
      `;
    } else {
      results = await prisma.$queryRaw`
        SELECT 
          id,
          source_type as "sourceType",
          COALESCE(document_id, curated_content_id) as "sourceId",
          content_text as "contentText",
          (1 - (embedding <=> ${embeddingString}::vector)) as similarity,
          token_count as "tokenCount",
          chunk_order as "chunkOrder"
        FROM content_chunks
        WHERE (1 - (embedding <=> ${embeddingString}::vector)) >= ${threshold}
          AND content_text ILIKE ${`%${queryText}%`}
        ORDER BY 
          (1 - (embedding <=> ${embeddingString}::vector)) DESC,
          CASE WHEN content_text ILIKE ${`%${queryText}%`} THEN 1 ELSE 0 END DESC
        LIMIT ${limit}
      `;
    }

    return results as SimilaritySearchResult[];
  }

  /**
   * Story 3.4 - Stores embedding with extended metadata for content analysis
   */
  async storeEmbeddingWithMetadata(data: {
    chunkId: string;
    embedding: number[];
    qualityScore?: number;
    chunkMetadata?: any;
    deduplicationHash?: string;
    processingTimeMs?: number;
    batchId?: string;
  }) {
    try {
      const embeddingString = `[${data.embedding.join(',')}]`;
      
      await prisma.$executeRaw`
        UPDATE content_chunks 
        SET 
          embedding = ${embeddingString}::vector,
          quality_score = ${data.qualityScore || null},
          chunk_metadata = ${JSON.stringify(data.chunkMetadata || {})},
          deduplication_hash = ${data.deduplicationHash || null},
          processing_time_ms = ${data.processingTimeMs || null},
          batch_id = ${data.batchId || null}
        WHERE id = ${data.chunkId}
      `;
      
      logger.debug('Stored embedding with metadata', {
        chunkId: data.chunkId,
        batchId: data.batchId,
        qualityScore: data.qualityScore
      });
    } catch (error) {
      logger.error('Failed to store embedding with metadata', {
        chunkId: data.chunkId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Story 3.4 - Batch stores multiple embeddings efficiently
   */
  async batchStoreEmbeddings(
    embeddings: Array<{
      chunkId: string;
      embedding: number[];
      qualityScore?: number;
      chunkMetadata?: any;
      deduplicationHash?: string;
      processingTimeMs?: number;
      batchId?: string;
    }>
  ) {
    try {
      const updates = embeddings.map(data => {
        const embeddingString = `[${data.embedding.join(',')}]`;
        return prisma.$executeRaw`
          UPDATE content_chunks 
          SET 
            embedding = ${embeddingString}::vector,
            quality_score = ${data.qualityScore || null},
            chunk_metadata = ${JSON.stringify(data.chunkMetadata || {})},
            deduplication_hash = ${data.deduplicationHash || null},
            processing_time_ms = ${data.processingTimeMs || null},
            batch_id = ${data.batchId || null}
          WHERE id = ${data.chunkId}
        `;
      });

      await prisma.$transaction(updates);
      
      logger.info('Batch stored embeddings', {
        count: embeddings.length,
        batchId: embeddings[0]?.batchId
      });
    } catch (error) {
      logger.error('Failed to batch store embeddings', {
        count: embeddings.length,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Story 3.4 - Quality-filtered similarity search
   */
  async searchSimilarContentWithQuality(
    queryEmbedding: number[],
    options: SearchOptions & { 
      minQualityScore?: number;
      contentTypes?: string[];
      excludeNoise?: boolean;
    } = {}
  ): Promise<SimilaritySearchResult[]> {
    // Input validation
    if (!Array.isArray(queryEmbedding) || queryEmbedding.length !== 1536) {
      throw new Error('Invalid embedding vector: must be array of 1536 numbers');
    }
    
    const { 
      threshold = 0.7, 
      limit = 10, 
      sourceType,
      minQualityScore = 0.3,
      contentTypes = ['BODY'],
      excludeNoise = true
    } = options;
    
    const embeddingString = `[${queryEmbedding.join(',')}]`;

    // Build WHERE conditions
    let whereConditions = [];
    let params: any[] = [];

    // Basic similarity threshold
    whereConditions.push(`(1 - (cc.embedding <=> $${params.length + 1}::vector)) >= $${params.length + 2}`);
    params.push(embeddingString, threshold);

    // Source type filter
    if (sourceType) {
      whereConditions.push(`cc.source_type = $${params.length + 1}`);
      params.push(sourceType);
    }

    // Quality filter
    if (minQualityScore > 0) {
      whereConditions.push(`(cc.quality_score IS NULL OR cc.quality_score >= $${params.length + 1})`);
      params.push(minQualityScore);
    }

    // Content type filter
    if (contentTypes.length > 0) {
      whereConditions.push(`(cqm.content_type IS NULL OR cqm.content_type = ANY($${params.length + 1}))`);
      params.push(contentTypes);
    }

    // Exclude noise
    if (excludeNoise) {
      whereConditions.push(`(cqm.content_type IS NULL OR cqm.content_type != 'NOISE')`);
    }

    const whereClause = whereConditions.length > 0 ? 'WHERE ' + whereConditions.join(' AND ') : '';

    const query = `
      SELECT 
        cc.id,
        cc.source_type as "sourceType",
        COALESCE(cc.document_id, cc.curated_content_id) as "sourceId",
        cc.content_text as "contentText",
        (1 - (cc.embedding <=> $1::vector)) as similarity,
        cc.token_count as "tokenCount",
        cc.chunk_order as "chunkOrder",
        cc.quality_score as "qualityScore",
        cqm.content_type as "contentType",
        cc.batch_id as "batchId"
      FROM content_chunks cc
      LEFT JOIN content_quality_metrics cqm ON cc.id = cqm.chunk_id
      ${whereClause}
      ORDER BY cc.embedding <=> $1::vector
      LIMIT $${params.length + 1}
    `;

    params.unshift(embeddingString); // Add embedding as first param
    params.push(limit);

    const results = await prisma.$queryRawUnsafe(query, ...params);
    
    logger.debug('Quality-filtered similarity search completed', {
      resultCount: (results as any[]).length,
      threshold,
      minQualityScore,
      contentTypes,
      excludeNoise
    });

    return results as SimilaritySearchResult[];
  }

  /**
   * Story 3.4 - Deduplication search using embedding similarity
   */
  async findPotentialDuplicates(
    chunkId: string,
    similarityThreshold: number = 0.95
  ): Promise<Array<{
    id: string;
    similarity: number;
    contentText: string;
    deduplicationHash?: string;
  }>> {
    const chunk = await prisma.content_chunks.findUnique({
      where: { id: chunkId },
      select: { embedding: true, content_text: true, id: true }
    });

    if (!chunk || !chunk.embedding) {
      throw new Error(`Chunk not found or missing embedding: ${chunkId}`);
    }

    // Convert embedding from database format
    const embeddingArray = this.parseEmbeddingFromDb(chunk.embedding as any);
    const embeddingString = `[${embeddingArray.join(',')}]`;

    const results = await prisma.$queryRaw`
      SELECT 
        id,
        (1 - (embedding <=> ${embeddingString}::vector)) as similarity,
        content_text as "contentText",
        deduplication_hash as "deduplicationHash"
      FROM content_chunks
      WHERE id != ${chunkId}
        AND embedding IS NOT NULL
        AND (1 - (embedding <=> ${embeddingString}::vector)) >= ${similarityThreshold}
      ORDER BY embedding <=> ${embeddingString}::vector
      LIMIT 20
    `;

    return results as Array<{
      id: string;
      similarity: number;
      contentText: string;
      deduplicationHash?: string;
    }>;
  }

  /**
   * Story 3.4 - Get embedding statistics for analysis
   */
  async getEmbeddingStatistics(documentId?: string): Promise<{
    totalChunks: number;
    chunksWithEmbeddings: number;
    averageQualityScore: number;
    embeddingCoverage: number;
    qualityDistribution: Record<string, number>;
    contentTypeDistribution: Record<string, number>;
  }> {
    let whereClause = '';
    let params: any[] = [];

    if (documentId) {
      whereClause = 'WHERE cc.document_id = $1';
      params = [documentId];
    }

    const query = `
      SELECT 
        COUNT(*) as total_chunks,
        COUNT(cc.embedding) as chunks_with_embeddings,
        AVG(cc.quality_score) as avg_quality_score,
        COUNT(cc.embedding)::float / COUNT(*) as embedding_coverage
      FROM content_chunks cc
      ${whereClause}
    `;

    const [stats] = await prisma.$queryRawUnsafe(query, ...params) as any[];

    // Get quality distribution
    const qualityQuery = `
      SELECT 
        CASE 
          WHEN cc.quality_score IS NULL THEN 'unscored'
          WHEN cc.quality_score < 0.3 THEN 'low'
          WHEN cc.quality_score < 0.6 THEN 'medium' 
          ELSE 'high'
        END as quality_range,
        COUNT(*) as count
      FROM content_chunks cc
      ${whereClause}
      GROUP BY 1
    `;

    const qualityDist = await prisma.$queryRawUnsafe(qualityQuery, ...params) as any[];
    const qualityDistribution: Record<string, number> = {};
    qualityDist.forEach(row => {
      qualityDistribution[row.quality_range] = parseInt(row.count);
    });

    // Get content type distribution
    const contentTypeQuery = `
      SELECT 
        COALESCE(cqm.content_type, 'unknown') as content_type,
        COUNT(*) as count
      FROM content_chunks cc
      LEFT JOIN content_quality_metrics cqm ON cc.id = cqm.chunk_id
      ${whereClause}
      GROUP BY 1
    `;

    const contentTypeDist = await prisma.$queryRawUnsafe(contentTypeQuery, ...params) as any[];
    const contentTypeDistribution: Record<string, number> = {};
    contentTypeDist.forEach(row => {
      contentTypeDistribution[row.content_type] = parseInt(row.count);
    });

    return {
      totalChunks: parseInt(stats.total_chunks),
      chunksWithEmbeddings: parseInt(stats.chunks_with_embeddings),
      averageQualityScore: parseFloat(stats.avg_quality_score) || 0,
      embeddingCoverage: parseFloat(stats.embedding_coverage) || 0,
      qualityDistribution,
      contentTypeDistribution
    };
  }

  /**
   * Story 3.4 - Create or update HNSW indexes for performance
   */
  async createOrUpdateHNSWIndexes(): Promise<void> {
    try {
      // Create HNSW index for vector similarity search if it doesn't exist
      await prisma.$executeRaw`
        DO $$ 
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_content_chunks_embedding_hnsw') THEN
            CREATE INDEX CONCURRENTLY idx_content_chunks_embedding_hnsw 
            ON content_chunks USING hnsw (embedding vector_cosine_ops) 
            WITH (m = 16, ef_construction = 64);
          END IF;
        END $$;
      `;

      logger.info('HNSW indexes created or verified successfully');
    } catch (error) {
      logger.error('Failed to create HNSW indexes', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Helper method to parse embedding from database format
   */
  private parseEmbeddingFromDb(embedding: any): number[] {
    if (typeof embedding === 'string') {
      // Parse string format "[1,2,3,...]"
      return JSON.parse(embedding);
    } else if (Array.isArray(embedding)) {
      return embedding;
    }
    throw new Error('Invalid embedding format from database');
  }

  /**
   * Story 3.4 - Get chunks that need embedding generation
   */
  async getChunksNeedingEmbeddings(
    documentId?: string,
    limit: number = 100
  ): Promise<Array<{
    id: string;
    contentText: string;
    tokenCount: number;
    chunkOrder: number;
    documentId?: string;
  }>> {
    let whereClause = 'WHERE cc.embedding IS NULL';
    let params: any[] = [];

    if (documentId) {
      whereClause += ' AND cc.document_id = $1';
      params = [documentId];
    }

    const query = `
      SELECT 
        cc.id,
        cc.content_text as "contentText",
        cc.token_count as "tokenCount", 
        cc.chunk_order as "chunkOrder",
        cc.document_id as "documentId"
      FROM content_chunks cc
      ${whereClause}
      ORDER BY cc.document_id, cc.chunk_order
      LIMIT $${params.length + 1}
    `;

    params.push(limit);

    const results = await prisma.$queryRawUnsafe(query, ...params);
    return results as Array<{
      id: string;
      contentText: string;
      tokenCount: number;
      chunkOrder: number;
      documentId?: string;
    }>;
  }
}

export const vectorRepository = new VectorRepository();