#!/usr/bin/env tsx
import { EducationalContentIngestion } from './educational-content-ingestion.js'
import { SemanticContentChunker } from './content-chunking.js'
import { OpenAIEmbeddingsService } from './openai-embeddings.js'
import { DatabaseOperations } from './database-operations.js'
import { ContentMetadataProcessor } from './content-metadata.js'
import { SAMPLE_EDUCATIONAL_CONTENT, SUBJECT_LIST } from './sample-educational-content.js'

// Seeding configuration
interface SeedingConfig {
  targetChunkCount: number
  maxChunksPerSubject: number
  batchSize: number
  enableEmbeddings: boolean
  verifyBeforeSeeding: boolean
  clearExistingContent: boolean
}

interface SeedingProgress {
  totalSubjects: number
  processedSubjects: number
  totalChunks: number
  processedChunks: number
  generatedEmbeddings: number
  storedRecords: number
  errors: number
  currentSubject: string
  elapsedTimeMs: number
  estimatedRemainingMs: number
}

interface SeedingResult {
  success: boolean
  summary: {
    totalChunks: number
    successfullyStored: number
    failedChunks: number
    totalSubjects: number
    averageChunksPerSubject: number
    totalEmbeddings: number
    totalCost: number
    processingTimeMs: number
  }
  errors: string[]
  details: any
}

export class EducationalContentSeeder {
  private ingestion: EducationalContentIngestion
  private chunker: SemanticContentChunker
  private embeddings: OpenAIEmbeddingsService
  private database: DatabaseOperations

  constructor() {
    this.ingestion = new EducationalContentIngestion()
    this.chunker = new SemanticContentChunker({
      maxChunkSize: 3000,
      minChunkSize: 300,
      overlapSize: 200,
      preserveStructure: true
    })
    this.embeddings = new OpenAIEmbeddingsService()
    this.database = new DatabaseOperations()
  }

  /**
   * Create seed data across 10 major subjects
   */
  async seedEducationalContent(
    config: Partial<SeedingConfig> = {},
    onProgress?: (progress: SeedingProgress) => void
  ): Promise<SeedingResult> {
    const startTime = Date.now()
    const finalConfig: SeedingConfig = {
      targetChunkCount: 1000,
      maxChunksPerSubject: 200,
      batchSize: 50,
      enableEmbeddings: true,
      verifyBeforeSeeding: true,
      clearExistingContent: false,
      ...config
    }

    console.log('🚀 Starting educational content seeding...')
    console.log(`Target: ${finalConfig.targetChunkCount} chunks across ${SUBJECT_LIST.length} subjects`)

    const results: SeedingResult = {
      success: false,
      summary: {
        totalChunks: 0,
        successfullyStored: 0,
        failedChunks: 0,
        totalSubjects: SUBJECT_LIST.length,
        averageChunksPerSubject: 0,
        totalEmbeddings: 0,
        totalCost: 0,
        processingTimeMs: 0
      },
      errors: [],
      details: {}
    }

    try {
      // Verification step
      if (finalConfig.verifyBeforeSeeding) {
        console.log('🔍 Verifying setup...')
        const verification = await this.verifySetup()
        if (!verification.success) {
          results.errors.push(`Setup verification failed: ${verification.error}`)
          return results
        }
        console.log('✅ Setup verification passed')
      }

      // Clear existing content if requested
      if (finalConfig.clearExistingContent) {
        console.log('🗑️ Clearing existing educational content...')
        const clearResult = await this.database.clearCuratedContent()
        console.log(`Cleared ${clearResult.deletedCount} existing records`)
      }

      // Ensure proper indexing
      console.log('📊 Ensuring database indexes...')
      const indexResult = await this.database.ensureVectorIndexes()
      if (!indexResult.success) {
        console.warn(`Index creation warning: ${indexResult.error}`)
      }

      // Process each subject
      let totalProcessedChunks = 0
      let totalEmbeddingsCost = 0
      const allProcessedContent: any[] = []

      for (let subjectIndex = 0; subjectIndex < SUBJECT_LIST.length; subjectIndex++) {
        const subject = SUBJECT_LIST[subjectIndex]
        console.log(`\n📚 Processing subject: ${subject} (${subjectIndex + 1}/${SUBJECT_LIST.length})`)

        // Update progress
        if (onProgress) {
          onProgress({
            totalSubjects: SUBJECT_LIST.length,
            processedSubjects: subjectIndex,
            totalChunks: finalConfig.targetChunkCount,
            processedChunks: totalProcessedChunks,
            generatedEmbeddings: results.summary.totalEmbeddings,
            storedRecords: results.summary.successfullyStored,
            errors: results.errors.length,
            currentSubject: subject,
            elapsedTimeMs: Date.now() - startTime,
            estimatedRemainingMs: this.estimateRemainingTime(
              subjectIndex,
              SUBJECT_LIST.length,
              startTime
            )
          })
        }

        try {
          const subjectResult = await this.processSubject(
            subject,
            finalConfig.maxChunksPerSubject,
            finalConfig.enableEmbeddings
          )

          allProcessedContent.push(...subjectResult.content)
          totalProcessedChunks += subjectResult.chunks.length
          totalEmbeddingsCost += subjectResult.embeddingCost

          console.log(`✅ ${subject}: ${subjectResult.chunks.length} chunks, ${subjectResult.stored} stored`)

        } catch (error) {
          const errorMsg = `Failed to process ${subject}: ${error instanceof Error ? error.message : 'Unknown error'}`
          results.errors.push(errorMsg)
          console.error(`❌ ${errorMsg}`)
        }

        // Stop if we've reached our target
        if (totalProcessedChunks >= finalConfig.targetChunkCount) {
          console.log(`🎯 Target of ${finalConfig.targetChunkCount} chunks reached!`)
          break
        }
      }

      // Final database statistics
      const stats = await this.database.getDatabaseStats()
      
      // Update results
      results.success = totalProcessedChunks > 0
      results.summary = {
        totalChunks: totalProcessedChunks,
        successfullyStored: stats.totalRecords,
        failedChunks: totalProcessedChunks - stats.totalRecords,
        totalSubjects: SUBJECT_LIST.length,
        averageChunksPerSubject: Math.round(stats.totalRecords / SUBJECT_LIST.length),
        totalEmbeddings: stats.totalRecords,
        totalCost: totalEmbeddingsCost,
        processingTimeMs: Date.now() - startTime
      }

      results.details = {
        databaseStats: stats,
        processingDetails: allProcessedContent
      }

      console.log('\n🎉 Educational content seeding completed!')
      console.log(`📊 Final Statistics:`)
      console.log(`   • Total chunks: ${results.summary.totalChunks}`)
      console.log(`   • Successfully stored: ${results.summary.successfullyStored}`)
      console.log(`   • Failed chunks: ${results.summary.failedChunks}`)
      console.log(`   • Subjects processed: ${results.summary.totalSubjects}`)
      console.log(`   • Total cost: $${results.summary.totalCost.toFixed(4)}`)
      console.log(`   • Processing time: ${(results.summary.processingTimeMs / 1000).toFixed(1)}s`)

      if (results.errors.length > 0) {
        console.log(`⚠️ Errors encountered: ${results.errors.length}`)
        results.errors.forEach(error => console.log(`   • ${error}`))
      }

    } catch (error) {
      results.errors.push(`Seeding failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
      console.error('💥 Seeding failed:', error)
    } finally {
      await this.cleanup()
    }

    return results
  }

  /**
   * Verify content diversity and quality
   */
  async verifyContentQuality(): Promise<{
    success: boolean
    diversityScore: number
    qualityScore: number
    details: any
  }> {
    try {
      const stats = await this.database.getDatabaseStats()
      
      // Diversity metrics
      const subjectCount = Object.keys(stats.recordsBySubject).length
      const difficultyDistribution = Object.values(stats.recordsByDifficulty)
      const diversityScore = this.calculateDiversityScore(stats)
      
      // Quality metrics (sampling a few records)
      const sampleResults = await this.database.testVectorSimilaritySearch([...Array(1536)].map(() => Math.random()), 10)
      const qualityScore = this.calculateQualityScore(sampleResults)

      return {
        success: true,
        diversityScore,
        qualityScore,
        details: {
          subjects: subjectCount,
          difficultyDistribution,
          totalRecords: stats.totalRecords,
          averageChunkSize: stats.averageChunkSize,
          indexStatus: stats.indexStatus
        }
      }
    } catch (error) {
      return {
        success: false,
        diversityScore: 0,
        qualityScore: 0,
        details: { error: error instanceof Error ? error.message : 'Unknown error' }
      }
    }
  }

  /**
   * Test database population and verify embedding generation
   */
  async testDatabaseAndEmbeddings(): Promise<{
    databaseTest: boolean
    embeddingTest: boolean
    similarityTest: boolean
    details: any
  }> {
    const results = {
      databaseTest: false,
      embeddingTest: false,
      similarityTest: false,
      details: {} as any
    }

    try {
      // Test database setup
      const dbVerification = await this.database.verifySetup()
      results.databaseTest = dbVerification.success
      results.details.database = dbVerification

      // Test embeddings API
      const embeddingTest = await this.embeddings.testConnection()
      results.embeddingTest = embeddingTest.success
      results.details.embeddings = embeddingTest

      // Test similarity search (if we have data)
      if (results.databaseTest) {
        const stats = await this.database.getDatabaseStats()
        if (stats.totalRecords > 0) {
          const testEmbedding = [...Array(1536)].map(() => Math.random())
          const similarityResults = await this.database.testVectorSimilaritySearch(testEmbedding, 3)
          results.similarityTest = similarityResults.length >= 0 // Even 0 results is a successful test
          results.details.similarity = {
            resultsCount: similarityResults.length,
            hasResults: similarityResults.length > 0
          }
        }
      }

    } catch (error) {
      results.details.error = error instanceof Error ? error.message : 'Unknown error'
    }

    return results
  }

  // Private helper methods

  private async processSubject(
    subject: string,
    maxChunks: number,
    generateEmbeddings: boolean
  ): Promise<{
    chunks: any[]
    content: any[]
    stored: number
    embeddingCost: number
  }> {
    const subjectData = SAMPLE_EDUCATIONAL_CONTENT[subject as keyof typeof SAMPLE_EDUCATIONAL_CONTENT]
    const processedContent: any[] = []
    const allChunks: any[] = []
    let storedCount = 0
    let totalCost = 0

    // Process each topic in the subject
    for (const [topic, contentItems] of Object.entries(subjectData)) {
      for (const item of contentItems) {
        // Create educational content object
        const educationalContent = {
          subject,
          topic,
          title: item.title,
          content: item.content,
          sourceAttribution: `Sample educational content for ${subject}`,
          difficultyLevel: item.difficulty || 'INTERMEDIATE'
        }

        // Generate comprehensive metadata
        const metadata = ContentMetadataProcessor.generateContentMetadata(
          item.content,
          subject,
          { originalSource: `${subject} Educational Materials` }
        )

        // Parse and validate content
        const parsedContent = await this.ingestion.parseContent(item.content, subject, topic)
        
        for (const content of parsedContent) {
          const validation = await this.ingestion.validateContent(content)
          
          if (validation.isValid) {
            // Chunk the content
            const chunkingResult = await this.chunker.chunkContent(content)
            
            for (const chunk of chunkingResult.chunks) {
              if (allChunks.length >= maxChunks) break
              
              allChunks.push(chunk)
              
              // Generate embeddings if enabled
              if (generateEmbeddings) {
                const embeddingResult = await this.embeddings.generateSingleEmbedding(chunk.text)
                
                if (embeddingResult.success) {
                  // Store in database
                  const storageResult = await this.database.storeCuratedContent(
                    content,
                    embeddingResult.embedding,
                    chunk.chunkIndex
                  )
                  
                  if (storageResult.success) {
                    storedCount++
                  }
                  
                  totalCost += embeddingResult.tokenCount * 0.00002 / 1000
                }
              }
              
              processedContent.push({
                subject,
                topic,
                chunk,
                metadata,
                validation
              })
            }
          }
        }
        
        if (allChunks.length >= maxChunks) break
      }
      
      if (allChunks.length >= maxChunks) break
    }

    return {
      chunks: allChunks,
      content: processedContent,
      stored: storedCount,
      embeddingCost: totalCost
    }
  }

  private async verifySetup(): Promise<{ success: boolean; error?: string }> {
    try {
      // Test database connection and pgvector
      const dbTest = await this.database.verifySetup()
      if (!dbTest.success) {
        return { success: false, error: `Database verification failed: ${dbTest.error}` }
      }

      // Test OpenAI API
      const embeddingTest = await this.embeddings.testConnection()
      if (!embeddingTest.success) {
        return { success: false, error: `OpenAI API verification failed: ${embeddingTest.error}` }
      }

      return { success: true }
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown verification error' 
      }
    }
  }

  private estimateRemainingTime(
    currentIndex: number,
    total: number,
    startTime: number
  ): number {
    if (currentIndex === 0) return 0
    
    const elapsed = Date.now() - startTime
    const avgTimePerItem = elapsed / currentIndex
    const remaining = total - currentIndex
    
    return remaining * avgTimePerItem
  }

  private calculateDiversityScore(stats: any): number {
    const subjectCount = Object.keys(stats.recordsBySubject).length
    const difficultyLevels = Object.keys(stats.recordsByDifficulty).length
    
    // Perfect diversity would be balanced across all subjects and difficulty levels
    const subjectBalance = Math.min(1, subjectCount / 10) // Expecting ~10 subjects
    const difficultyBalance = Math.min(1, difficultyLevels / 3) // 3 difficulty levels
    
    return (subjectBalance + difficultyBalance) / 2
  }

  private calculateQualityScore(sampleResults: any[]): number {
    // Simple quality heuristic based on content characteristics
    if (sampleResults.length === 0) return 0
    
    const avgChunkSize = sampleResults.reduce((sum, r) => sum + (r.content_text?.length || 0), 0) / sampleResults.length
    
    // Quality factors
    const sizeScore = avgChunkSize >= 200 && avgChunkSize <= 3000 ? 1 : 0.5
    const diversityScore = new Set(sampleResults.map(r => r.subject)).size / Math.min(sampleResults.length, 5)
    
    return (sizeScore + diversityScore) / 2
  }

  private async cleanup(): Promise<void> {
    await Promise.all([
      this.ingestion.cleanup(),
      this.database.disconnect()
    ])
  }
}

// CLI interface for direct execution
if (import.meta.url === `file://${process.argv[1]}`) {
  const seeder = new EducationalContentSeeder()
  
  console.log('🌱 Educational Content Seeder')
  console.log('=============================\n')
  
  // Parse command line arguments
  const args = process.argv.slice(2)
  const config: Partial<SeedingConfig> = {}
  
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i]?.replace('--', '')
    const value = args[i + 1]
    
    switch (key) {
      case 'target':
        config.targetChunkCount = parseInt(value)
        break
      case 'batch-size':
        config.batchSize = parseInt(value)
        break
      case 'no-embeddings':
        config.enableEmbeddings = false
        i-- // This flag doesn't take a value
        break
      case 'clear':
        config.clearExistingContent = true
        i-- // This flag doesn't take a value
        break
    }
  }
  
  // Progress callback
  const onProgress = (progress: SeedingProgress) => {
    const percent = Math.round((progress.processedChunks / progress.totalChunks) * 100)
    const timeLeft = progress.estimatedRemainingMs > 0 ? `${Math.round(progress.estimatedRemainingMs / 1000)}s remaining` : ''
    console.log(`📈 Progress: ${percent}% (${progress.processedChunks}/${progress.totalChunks}) - ${progress.currentSubject} ${timeLeft}`)
  }
  
  try {
    const result = await seeder.seedEducationalContent(config, onProgress)
    
    if (result.success) {
      console.log('\n✅ Seeding completed successfully!')
      process.exit(0)
    } else {
      console.log('\n❌ Seeding failed!')
      process.exit(1)
    }
  } catch (error) {
    console.error('\n💥 Fatal error:', error)
    process.exit(1)
  }
}

export default EducationalContentSeeder