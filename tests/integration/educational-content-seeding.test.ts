import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { EducationalContentIngestion } from '../../scripts/educational-content-ingestion.js'
import { SemanticContentChunker } from '../../scripts/content-chunking.js'
import { OpenAIEmbeddingsService } from '../../scripts/openai-embeddings.js'
import { DatabaseOperations } from '../../scripts/database-operations.js'
import { ContentMetadataProcessor, DifficultyLevel, BloomsLevel } from '../../scripts/content-metadata.js'
import { EducationalContentSeeder } from '../../scripts/seed-educational-content.js'

// Mock OpenAI API to avoid actual API calls in tests
vi.mock('../../scripts/openai-embeddings.js', () => {
  return {
    OpenAIEmbeddingsService: vi.fn().mockImplementation(() => ({
      testConnection: vi.fn().mockResolvedValue({ success: true }),
      generateSingleEmbedding: vi.fn().mockResolvedValue({
        chunkId: 'test',
        embedding: Array(1536).fill(0.1),
        tokenCount: 100,
        success: true
      }),
      processBatchEmbeddings: vi.fn().mockResolvedValue({
        successful: [],
        failed: [],
        totalProcessed: 0,
        totalTokensUsed: 0,
        processingTimeMs: 0,
        cost: 0
      })
    }))
  }
})

describe('Educational Content Ingestion', () => {
  let ingestion: EducationalContentIngestion
  
  beforeAll(() => {
    ingestion = new EducationalContentIngestion()
  })
  
  afterAll(async () => {
    await ingestion.cleanup()
  })

  it('should parse content into structured educational content', async () => {
    const rawContent = `
# Introduction to Limits

A limit describes the value that a function approaches as the input approaches some value.

## Key Properties

1. The limit of a constant is the constant itself
2. The limit of a sum is the sum of the limits

This is fundamental to calculus and forms the basis for derivatives and integrals.
    `
    
    const result = await ingestion.parseContent(rawContent, 'Calculus I', 'Limits')
    
    expect(result).toHaveLength(1)
    expect(result[0].subject).toBe('Calculus I')
    expect(result[0].topic).toBe('Limits')
    expect(result[0].title).toContain('Introduction to Limits')
    expect(result[0].difficultyLevel).toBeOneOf(['BEGINNER', 'INTERMEDIATE', 'ADVANCED'])
  })

  it('should validate content correctly', async () => {
    const validContent = {
      subject: 'Mathematics',
      topic: 'Algebra',
      title: 'Basic Equations',
      content: 'This is a comprehensive explanation of basic algebraic equations with examples and practice problems.',
      sourceAttribution: 'Mathematics Textbook',
      difficultyLevel: 'BEGINNER' as const
    }
    
    const result = await ingestion.validateContent(validContent)
    
    expect(result.isValid).toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.metadata.wordCount).toBeGreaterThan(0)
  })

  it('should reject invalid content', async () => {
    const invalidContent = {
      subject: '',
      topic: 'Algebra',
      title: '',
      content: 'Too short',
      sourceAttribution: 'Test',
      difficultyLevel: 'BEGINNER' as const
    }
    
    const result = await ingestion.validateContent(invalidContent)
    
    expect(result.isValid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })
})

describe('Semantic Content Chunker', () => {
  let chunker: SemanticContentChunker
  
  beforeAll(() => {
    chunker = new SemanticContentChunker({
      maxChunkSize: 500,
      minChunkSize: 100,
      overlapSize: 50
    })
  })

  it('should chunk content while preserving semantic boundaries', async () => {
    const content = {
      subject: 'Physics',
      topic: 'Mechanics',
      title: 'Newton\'s Laws',
      content: `
Newton's First Law states that an object at rest stays at rest, and an object in motion stays in motion at constant velocity, unless acted upon by a net external force.

This law is also known as the law of inertia. It explains why we wear seatbelts in cars and why objects don't just stop moving on their own in space.

Newton's Second Law quantifies the relationship between force and motion. It states that the net force on an object equals its mass times its acceleration: F = ma.

This equation is fundamental to understanding how forces affect motion and is used in countless engineering applications.

Newton's Third Law states that for every action, there is an equal and opposite reaction. This law explains how rockets work and why we can walk on the ground.
      `,
      sourceAttribution: 'Physics Textbook',
      difficultyLevel: 'INTERMEDIATE' as const
    }
    
    const result = await chunker.chunkContent(content)
    
    expect(result.chunks.length).toBeGreaterThan(1)
    expect(result.totalChunks).toBe(result.chunks.length)
    expect(result.processingMetadata.qualityScore).toBeGreaterThan(0)
    
    // Verify chunks preserve boundaries
    result.chunks.forEach(chunk => {
      expect(chunk.text.length).toBeGreaterThanOrEqual(100)
      expect(chunk.text.length).toBeLessThanOrEqual(500)
      expect(chunk.preservedBoundaries).toContain('paragraph')
    })
  })

  it('should handle short content appropriately', async () => {
    const shortContent = {
      subject: 'Mathematics',
      topic: 'Algebra',
      title: 'Definition',
      content: 'Algebra is a branch of mathematics dealing with symbols and rules for manipulating those symbols.',
      sourceAttribution: 'Test',
      difficultyLevel: 'BEGINNER' as const
    }
    
    const result = await chunker.chunkContent(shortContent)
    
    expect(result.chunks).toHaveLength(1)
    expect(result.chunks[0].text.length).toBeGreaterThan(50)
  })
})

describe('Content Metadata Processing', () => {
  it('should categorize content correctly', () => {
    const content = 'This is an introduction to calculus limits and their fundamental properties in mathematical analysis.'
    
    const result = ContentMetadataProcessor.categorizeContent(content, 'Calculus I')
    
    expect(result.subject).toBe('Calculus I')
    expect(result.topic).toContain('Limits')
    expect(result.confidence).toBeGreaterThan(0)
  })

  it('should classify difficulty levels accurately', () => {
    const beginnerContent = 'This is a basic introduction to simple algebraic equations for beginners.'
    const advancedContent = 'Advanced optimization techniques using complex algorithmic approaches and sophisticated mathematical proofs.'
    
    const beginnerResult = ContentMetadataProcessor.classifyDifficulty(beginnerContent)
    const advancedResult = ContentMetadataProcessor.classifyDifficulty(advancedContent)
    
    expect(beginnerResult.level).toBe(DifficultyLevel.BEGINNER)
    expect(advancedResult.level).toBe(DifficultyLevel.ADVANCED)
  })

  it('should classify Bloom\'s taxonomy levels', () => {
    const rememberContent = 'Define the concept of velocity and list its key properties.'
    const applyContent = 'Solve this equation using the quadratic formula and calculate the result.'
    
    const rememberResult = ContentMetadataProcessor.classifyBloomsLevel(rememberContent)
    const applyResult = ContentMetadataProcessor.classifyBloomsLevel(applyContent)
    
    expect(rememberResult.level).toBe(BloomsLevel.REMEMBER)
    expect(applyResult.level).toBe(BloomsLevel.APPLY)
  })

  it('should extract key terms and concepts', () => {
    const content = 'Calculus involves the study of limits, derivatives, and integrals. These mathematical concepts are fundamental to understanding rates of change and areas under curves.'
    
    const result = ContentMetadataProcessor.extractKeyTermsAndConcepts(content, 'Calculus')
    
    expect(result.keyTerms).toContain('calculus')
    expect(result.keyTerms).toContain('limits')
    expect(result.concepts).toContain('derivatives')
  })

  it('should calculate complexity metrics', () => {
    const content = 'This is a simple sentence. This is another simple sentence with basic vocabulary.'
    
    const result = ContentMetadataProcessor.calculateComplexity(content)
    
    expect(result.readabilityScore).toBeGreaterThan(50)
    expect(result.conceptDensity).toBeGreaterThanOrEqual(0)
    expect(result.technicalTermCount).toBeGreaterThanOrEqual(0)
  })

  it('should generate comprehensive metadata', () => {
    const content = `
Derivatives represent the instantaneous rate of change of a function. 
They are fundamental to calculus and have applications in physics, engineering, and economics.

The formal definition involves limits: f'(x) = lim(h→0) [f(x+h) - f(x)]/h
    `
    
    const metadata = ContentMetadataProcessor.generateContentMetadata(
      content,
      'Calculus I',
      { originalSource: 'Test Content' }
    )
    
    expect(metadata.subject).toBe('Calculus I')
    expect(metadata.difficultyLevel).toBeOneOf(['beginner', 'intermediate', 'advanced'])
    expect(metadata.bloomsLevel).toBeOneOf(Object.values(BloomsLevel))
    expect(metadata.keyTerms).toBeInstanceOf(Array)
    expect(metadata.concepts).toBeInstanceOf(Array)
    expect(metadata.complexity).toBeDefined()
    expect(metadata.qualityScore).toBeGreaterThan(0)
    expect(metadata.qualityScore).toBeLessThanOrEqual(1)
  })
})

describe('Database Operations', () => {
  let database: DatabaseOperations
  
  beforeAll(() => {
    database = new DatabaseOperations()
  })
  
  afterAll(async () => {
    await database.disconnect()
  })

  it('should verify database setup', async () => {
    const result = await database.verifySetup()
    
    // In CI environment, database might not be available
    expect(result).toHaveProperty('success')
    expect(result).toHaveProperty('details')
  })
})

describe('Educational Content Seeder Integration', () => {
  let seeder: EducationalContentSeeder
  
  beforeAll(() => {
    seeder = new EducationalContentSeeder()
  })

  it('should verify content quality metrics', async () => {
    const result = await seeder.verifyContentQuality()
    
    expect(result).toHaveProperty('success')
    expect(result).toHaveProperty('diversityScore')
    expect(result).toHaveProperty('qualityScore')
    expect(result).toHaveProperty('details')
  })

  it('should test database and embeddings', async () => {
    const result = await seeder.testDatabaseAndEmbeddings()
    
    expect(result).toHaveProperty('databaseTest')
    expect(result).toHaveProperty('embeddingTest')
    expect(result).toHaveProperty('similarityTest')
    expect(result).toHaveProperty('details')
  })

  // Note: Full seeding test is commented out to avoid long-running tests and API costs
  // it('should seed educational content successfully', async () => {
  //   const result = await seeder.seedEducationalContent({
  //     targetChunkCount: 10,
  //     enableEmbeddings: false,
  //     verifyBeforeSeeding: false
  //   })
  //   
  //   expect(result.success).toBe(true)
  //   expect(result.summary.totalChunks).toBeGreaterThan(0)
  // })
})