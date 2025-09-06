import { PrismaClient } from '@prisma/client'
import { config } from '../src/lib/config.js'
import { EmbeddingResponse } from './openai-embeddings.js'
import { EducationalContent } from './educational-content-ingestion.js'
import { ContentChunk } from './content-chunking.js'
import { DATABASE_CONFIG, EMBEDDING_CONFIG } from './constants.js'

// Database storage interfaces
export interface CuratedContentRecord {
  id: string
  subject: string
  topic: string
  title: string
  content_text: string
  source_attribution: string
  difficulty_level: string
  embedding: number[]
  chunk_index: number
}

export interface StorageResult {
  success: boolean
  recordId?: string
  error?: string
}

export interface BatchStorageResult {
  successful: StorageResult[]
  failed: Array<{ data: any; error: string }>
  totalProcessed: number
  processingTimeMs: number
}

export interface VectorSearchResult {
  id: string
  subject: string
  topic: string
  title: string
  content_text: string
  difficulty_level: string
  similarity_score: number
  chunk_index: number
}

export interface DatabaseStats {
  totalRecords: number
  recordsBySubject: Record<string, number>
  recordsByDifficulty: Record<string, number>
  averageChunkSize: number
  indexStatus: {
    embeddingIndex: boolean
    subjectTopicIndex: boolean
    difficultyIndex: boolean
  }
}

export class DatabaseOperations {
  private prisma: PrismaClient

  constructor() {
    this.prisma = new PrismaClient({
      datasources: {
        db: {
          url: config.database.url
        }
      }
    })
  }

  /**
   * Implement curated_content table population
   */
  async storeCuratedContent(
    content: EducationalContent,
    embedding: number[],
    chunkIndex: number = 0
  ): Promise<StorageResult> {
    try {
      // Validate embedding dimensions
      if (embedding.length !== EMBEDDING_CONFIG.DIMENSIONS) {
        return {
          success: false,
          error: `Invalid embedding dimensions: expected ${EMBEDDING_CONFIG.DIMENSIONS}, got ${embedding.length}`
        }
      }

      const record = await this.prisma.curated_content.create({
        data: {
          subject: content.subject,
          topic: content.topic,
          title: content.title,
          content_text: content.content,
          source_attribution: content.sourceAttribution,
          difficulty_level: content.difficultyLevel.toLowerCase(),
          embedding: embedding, // Prisma handles pgvector conversion
          chunk_index: chunkIndex,
        }
      })

      return {
        success: true,
        recordId: record.id
      }
    } catch (error) {
      console.error('Error storing curated content:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown storage error'
      }
    }
  }

  /**
   * Store multiple curated content records in a batch
   */
  async batchStoreCuratedContent(
    contentWithEmbeddings: Array<{
      content: EducationalContent
      embedding: number[]
      chunkIndex: number
    }>
  ): Promise<BatchStorageResult> {
    const startTime = Date.now()
    const successful: StorageResult[] = []
    const failed: Array<{ data: any; error: string }> = []

    console.log(`Storing ${contentWithEmbeddings.length} curated content records...`)

    // Process in smaller batches to avoid memory issues and improve error handling
    const batchSize = 100
    const batches = this.createBatches(contentWithEmbeddings, batchSize)

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      const batch = batches[batchIndex]
      
      try {
        // Use Prisma transaction for atomicity within each batch
        const results = await this.prisma.$transaction(async (tx) => {
          const batchResults: StorageResult[] = []
          
          for (const item of batch) {
            try {
              // Validate embedding
              if (item.embedding.length !== 1536) {
                batchResults.push({
                  success: false,
                  error: `Invalid embedding dimensions for ${item.content.title}`
                })
                continue
              }

              const record = await tx.curated_content.create({
                data: {
                  subject: item.content.subject,
                  topic: item.content.topic,
                  title: item.content.title,
                  content_text: item.content.content,
                  source_attribution: item.content.sourceAttribution,
                  difficulty_level: item.content.difficultyLevel.toLowerCase(),
                  embedding: item.embedding,
                  chunk_index: item.chunkIndex,
                }
              })

              batchResults.push({
                success: true,
                recordId: record.id
              })
            } catch (error) {
              batchResults.push({
                success: false,
                error: error instanceof Error ? error.message : 'Record creation failed'
              })
            }
          }
          
          return batchResults
        })

        successful.push(...results.filter(r => r.success))
        
        // Add failed results to failed array
        results.filter(r => !r.success).forEach((result, index) => {
          failed.push({
            data: batch[index],
            error: result.error || 'Unknown error'
          })
        })

        console.log(`Batch ${batchIndex + 1}/${batches.length} completed. Success: ${results.filter(r => r.success).length}`)

      } catch (error) {
        console.error(`Batch ${batchIndex + 1} failed:`, error)
        
        // Add entire batch to failed results
        batch.forEach(item => {
          failed.push({
            data: item,
            error: error instanceof Error ? error.message : 'Batch transaction failed'
          })
        })
      }
    }

    const processingTime = Date.now() - startTime

    return {
      successful,
      failed,
      totalProcessed: successful.length + failed.length,
      processingTimeMs: processingTime
    }
  }

  /**
   * Add proper vector indexing for similarity search performance
   */
  async ensureVectorIndexes(): Promise<{ success: boolean; error?: string }> {
    try {
      // Check if indexes already exist and create them if they don't
      await this.prisma.$executeRaw`
        CREATE INDEX CONCURRENTLY IF NOT EXISTS curated_content_embedding_hnsw_idx 
        ON curated_content 
        USING hnsw (embedding vector_cosine_ops) 
        WITH (m = 16, ef_construction = 64);
      `

      // Create additional useful indexes
      await this.prisma.$executeRaw`
        CREATE INDEX CONCURRENTLY IF NOT EXISTS curated_content_subject_topic_idx 
        ON curated_content (subject, topic);
      `

      await this.prisma.$executeRaw`
        CREATE INDEX CONCURRENTLY IF NOT EXISTS curated_content_difficulty_idx 
        ON curated_content (difficulty_level);
      `

      console.log('Vector and supporting indexes ensured successfully')
      return { success: true }
    } catch (error) {
      console.error('Error creating indexes:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Index creation failed'
      }
    }
  }

  /**
   * Test vector similarity search functionality
   */
  async testVectorSimilaritySearch(
    queryEmbedding: number[],
    limit: number = 5,
    similarityThreshold: number = 0.7
  ): Promise<VectorSearchResult[]> {
    try {
      // Validate query embedding
      if (queryEmbedding.length !== 1536) {
        throw new Error(`Invalid query embedding dimensions: expected 1536, got ${queryEmbedding.length}`)
      }

      // Use raw SQL for vector similarity search with pgvector
      const results = await this.prisma.$queryRaw<VectorSearchResult[]>`
        SELECT 
          id,
          subject,
          topic,
          title,
          content_text,
          difficulty_level,
          chunk_index,
          1 - (embedding <=> ${queryEmbedding}::vector) as similarity_score
        FROM curated_content
        WHERE 1 - (embedding <=> ${queryEmbedding}::vector) > ${similarityThreshold}
        ORDER BY embedding <=> ${queryEmbedding}::vector
        LIMIT ${limit}
      `

      return results
    } catch (error) {
      console.error('Vector similarity search failed:', error)
      throw error
    }
  }

  /**
   * Advanced similarity search with filters
   */
  async similaritySearchWithFilters(
    queryEmbedding: number[],
    options: {
      subjects?: string[]
      topics?: string[]
      difficultyLevels?: string[]
      limit?: number
      similarityThreshold?: number
    } = {}
  ): Promise<VectorSearchResult[]> {
    const {
      subjects,
      topics,
      difficultyLevels,
      limit = 10,
      similarityThreshold = 0.7
    } = options

    try {
      let whereClause = `1 - (embedding <=> $1::vector) > $2`
      const params: any[] = [queryEmbedding, similarityThreshold]
      let paramIndex = 3

      // Add subject filter
      if (subjects && subjects.length > 0) {
        whereClause += ` AND subject = ANY($${paramIndex})`
        params.push(subjects)
        paramIndex++
      }

      // Add topic filter
      if (topics && topics.length > 0) {
        whereClause += ` AND topic = ANY($${paramIndex})`
        params.push(topics)
        paramIndex++
      }

      // Add difficulty level filter
      if (difficultyLevels && difficultyLevels.length > 0) {
        whereClause += ` AND difficulty_level = ANY($${paramIndex})`
        params.push(difficultyLevels)
        paramIndex++
      }

      const query = `
        SELECT 
          id,
          subject,
          topic,
          title,
          content_text,
          difficulty_level,
          chunk_index,
          1 - (embedding <=> $1::vector) as similarity_score
        FROM curated_content
        WHERE ${whereClause}
        ORDER BY embedding <=> $1::vector
        LIMIT $${paramIndex}
      `
      
      params.push(limit)

      const results = await this.prisma.$queryRawUnsafe<VectorSearchResult[]>(query, ...params)
      return results
    } catch (error) {
      console.error('Filtered similarity search failed:', error)
      throw error
    }
  }

  /**
   * Get database statistics and health metrics
   */
  async getDatabaseStats(): Promise<DatabaseStats> {
    try {
      // Get total record count
      const totalRecords = await this.prisma.curated_content.count()

      // Get records by subject
      const subjectCounts = await this.prisma.curated_content.groupBy({
        by: ['subject'],
        _count: { subject: true }
      })

      // Get records by difficulty
      const difficultyCounts = await this.prisma.curated_content.groupBy({
        by: ['difficulty_level'],
        _count: { difficulty_level: true }
      })

      // Calculate average chunk size
      const avgChunkSize = await this.prisma.$queryRaw<[{ avg: number }]>`
        SELECT AVG(LENGTH(content_text)) as avg FROM curated_content
      `

      // Check index status
      const indexStatus = await this.checkIndexStatus()

      return {
        totalRecords,
        recordsBySubject: Object.fromEntries(
          subjectCounts.map(s => [s.subject, s._count.subject])
        ),
        recordsByDifficulty: Object.fromEntries(
          difficultyCounts.map(d => [d.difficulty_level, d._count.difficulty_level])
        ),
        averageChunkSize: Math.round(avgChunkSize[0].avg || 0),
        indexStatus
      }
    } catch (error) {
      console.error('Error getting database stats:', error)
      throw error
    }
  }

  /**
   * Bulk delete curated content (useful for testing/cleanup)
   */
  async clearCuratedContent(subject?: string): Promise<{ deletedCount: number }> {
    try {
      const result = await this.prisma.curated_content.deleteMany({
        where: subject ? { subject } : {}
      })

      return { deletedCount: result.count }
    } catch (error) {
      console.error('Error clearing curated content:', error)
      throw error
    }
  }

  /**
   * Close database connection
   */
  async disconnect(): Promise<void> {
    await this.prisma.$disconnect()
  }

  // Private helper methods

  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = []
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize))
    }
    return batches
  }

  private async checkIndexStatus(): Promise<{
    embeddingIndex: boolean
    subjectTopicIndex: boolean
    difficultyIndex: boolean
  }> {
    try {
      const indexes = await this.prisma.$queryRaw<Array<{ indexname: string }>>`
        SELECT indexname 
        FROM pg_indexes 
        WHERE tablename = 'curated_content'
      `

      const indexNames = indexes.map(i => i.indexname)

      return {
        embeddingIndex: indexNames.some(name => 
          name.includes('embedding') && name.includes('hnsw')
        ),
        subjectTopicIndex: indexNames.some(name => 
          name.includes('subject') && name.includes('topic')
        ),
        difficultyIndex: indexNames.some(name => 
          name.includes('difficulty')
        )
      }
    } catch (error) {
      console.warn('Could not check index status:', error)
      return {
        embeddingIndex: false,
        subjectTopicIndex: false,
        difficultyIndex: false
      }
    }
  }

  /**
   * Verify database connection and pgvector extension
   */
  async verifySetup(): Promise<{ success: boolean; error?: string; details?: any }> {
    try {
      // Test basic connection
      await this.prisma.$queryRaw`SELECT 1`

      // Check if pgvector extension is available
      const extensions = await this.prisma.$queryRaw<Array<{ name: string }>>`
        SELECT name FROM pg_available_extensions WHERE name = 'vector'
      `

      if (extensions.length === 0) {
        return {
          success: false,
          error: 'pgvector extension is not available in this database'
        }
      }

      // Check if extension is installed
      const installedExtensions = await this.prisma.$queryRaw<Array<{ extname: string }>>`
        SELECT extname FROM pg_extension WHERE extname = 'vector'
      `

      // Get table information
      const tableInfo = await this.prisma.$queryRaw<Array<{ table_name: string; column_name: string; data_type: string }>>`
        SELECT table_name, column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = 'curated_content' AND column_name = 'embedding'
      `

      return {
        success: true,
        details: {
          pgvectorAvailable: extensions.length > 0,
          pgvectorInstalled: installedExtensions.length > 0,
          embeddingColumnExists: tableInfo.length > 0,
          embeddingColumnType: tableInfo[0]?.data_type || 'unknown'
        }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Database verification failed'
      }
    }
  }
}

export default DatabaseOperations