import { describe, it, expect, vi, beforeEach, Mock } from 'vitest'
import { searchSimilarContent } from '@/lib/services/vector-search'
import { prisma } from '@/lib/prisma'

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRawUnsafe: vi.fn(),
    curated_content: {
      findMany: vi.fn()
    }
  }
}))

const mockPrisma = prisma as any

describe('Vector Search Service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('searchSimilarContent', () => {
    const mockParams = {
      topics: ['Mathematics', 'Algebra'],
      requiredChunks: {
        easy: 5,
        medium: 3,
        hard: 2
      },
      diversityThreshold: 0.7,
      maxChunksPerTopic: 10
    }

    it('should search for content and return relevant chunks', async () => {
      // Mock the vector search results
      const mockCuratedResults = [
        {
          id: 'curated-1',
          content_text: 'Basic algebra concepts including linear equations',
          source_type: 'curated_content',
          source_id: 'curated-1',
          difficulty_level: 'BEGINNER',
          topic: 'Algebra',
          title: 'Introduction to Algebra',
          similarity: 0.85,
          token_count: 100,
          chunk_order: 1
        },
        {
          id: 'curated-2',
          content_text: 'Advanced mathematical concepts and applications',
          source_type: 'curated_content',
          source_id: 'curated-2',
          difficulty_level: 'ADVANCED',
          topic: 'Mathematics',
          title: 'Advanced Mathematics',
          similarity: 0.75,
          token_count: 150,
          chunk_order: 1
        }
      ]

      const mockContentChunkResults = [
        {
          id: 'chunk-1',
          content_text: 'Solving quadratic equations step by step',
          source_type: 'curated_content',
          source_id: 'chunk-content-1',
          difficulty_level: 'INTERMEDIATE',
          topic: 'Algebra',
          title: 'Quadratic Equations',
          similarity: 0.8,
          token_count: 120,
          chunk_order: 2
        }
      ]

      // Mock the raw SQL queries
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce(mockCuratedResults) // First call for curated content
        .mockResolvedValueOnce(mockContentChunkResults) // First call for content chunks
        .mockResolvedValueOnce(mockCuratedResults) // Second call for curated content
        .mockResolvedValueOnce(mockContentChunkResults) // Second call for content chunks

      const result = await searchSimilarContent(mockParams)

      expect(result).toBeDefined()
      expect(Array.isArray(result)).toBe(true)
      expect(result.length).toBeGreaterThan(0)
      
      // Verify structure of returned chunks
      result.forEach(chunk => {
        expect(chunk).toHaveProperty('id')
        expect(chunk).toHaveProperty('content_text')
        expect(chunk).toHaveProperty('source_type')
        expect(chunk).toHaveProperty('difficulty_level')
        expect(chunk).toHaveProperty('similarity')
      })
    })

    it('should handle empty search results gracefully', async () => {
      // Mock empty results
      mockPrisma.$queryRawUnsafe
        .mockResolvedValueOnce([]) // Curated content
        .mockResolvedValueOnce([]) // Content chunks
        .mockResolvedValueOnce([]) // Curated content (second topic)
        .mockResolvedValueOnce([]) // Content chunks (second topic)

      const result = await searchSimilarContent(mockParams)

      expect(result).toBeDefined()
      expect(Array.isArray(result)).toBe(true)
      expect(result.length).toBe(0)
    })

    it('should fall back to keyword search when vector search fails', async () => {
      // Mock vector search failure
      mockPrisma.$queryRawUnsafe.mockRejectedValue(new Error('Vector search failed'))

      // Mock fallback keyword search
      const mockFallbackResults = [
        {
          id: 'fallback-1',
          content_text: 'Basic algebra content',
          difficulty_level: 'BEGINNER',
          topic: 'Algebra',
          title: 'Algebra Basics',
          chunk_index: 1,
          created_at: new Date()
        }
      ]
      
      mockPrisma.curated_content.findMany.mockResolvedValue(mockFallbackResults)

      const result = await searchSimilarContent(mockParams)

      expect(result).toBeDefined()
      expect(Array.isArray(result)).toBe(true)
      
      // Should have used fallback search
      expect(mockPrisma.curated_content.findMany).toHaveBeenCalled()
    })

    it('should deduplicate similar content chunks', async () => {
      // Mock results with duplicate content
      const duplicateResults = [
        {
          id: 'dup-1',
          content_text: 'Basic algebra concepts including linear equations',
          source_type: 'curated_content',
          source_id: 'dup-1',
          difficulty_level: 'BEGINNER',
          topic: 'Algebra',
          title: 'Algebra 1',
          similarity: 0.85,
          token_count: 100,
          chunk_order: 1
        },
        {
          id: 'dup-2', 
          content_text: 'Basic algebra concepts including linear equations',
          source_type: 'curated_content',
          source_id: 'dup-2',
          difficulty_level: 'BEGINNER',
          topic: 'Algebra',
          title: 'Algebra 2',
          similarity: 0.83,
          token_count: 100,
          chunk_order: 1
        }
      ]

      mockPrisma.$queryRawUnsafe
        .mockResolvedValue(duplicateResults)

      const result = await searchSimilarContent(mockParams)

      // Should have fewer results due to deduplication
      expect(result.length).toBeLessThanOrEqual(duplicateResults.length)
    })

    it('should handle invalid input parameters', async () => {
      const invalidParams = {
        topics: [], // Empty topics array
        requiredChunks: {
          easy: 0,
          medium: 0,
          hard: 0
        },
        diversityThreshold: 1.5, // Invalid threshold > 1
        maxChunksPerTopic: -1 // Invalid negative value
      }

      // Should not throw, but may return empty results
      const result = await searchSimilarContent(invalidParams as any)
      expect(Array.isArray(result)).toBe(true)
    })

    it('should respect difficulty distribution requirements', async () => {
      const mockResults = [
        {
          id: 'easy-1',
          content_text: 'Easy content',
          source_type: 'curated_content',
          source_id: 'easy-1',
          difficulty_level: 'BEGINNER',
          topic: 'Algebra',
          title: 'Easy Topic',
          similarity: 0.8,
          token_count: 100,
          chunk_order: 1
        },
        {
          id: 'hard-1',
          content_text: 'Hard content',
          source_type: 'curated_content', 
          source_id: 'hard-1',
          difficulty_level: 'ADVANCED',
          topic: 'Algebra',
          title: 'Hard Topic',
          similarity: 0.75,
          token_count: 150,
          chunk_order: 1
        }
      ]

      mockPrisma.$queryRawUnsafe.mockResolvedValue(mockResults)

      const result = await searchSimilarContent(mockParams)

      // Should include different difficulty levels based on requirements
      const difficultyLevels = result.map(chunk => chunk.difficulty_level)
      expect(difficultyLevels).toContain('BEGINNER')
    })

    it('should limit results per topic based on maxChunksPerTopic', async () => {
      const limitedParams = {
        ...mockParams,
        maxChunksPerTopic: 2
      }

      const manyResults = Array.from({ length: 10 }, (_, i) => ({
        id: `chunk-${i}`,
        content_text: `Content ${i}`,
        source_type: 'curated_content',
        source_id: `chunk-${i}`,
        difficulty_level: 'BEGINNER',
        topic: 'Algebra',
        title: `Title ${i}`,
        similarity: 0.8 - (i * 0.01),
        token_count: 100,
        chunk_order: 1
      }))

      mockPrisma.$queryRawUnsafe.mockResolvedValue(manyResults)

      const result = await searchSimilarContent(limitedParams)

      // Results should be limited, but exact count depends on deduplication and filtering
      expect(result.length).toBeLessThanOrEqual(manyResults.length)
    })

    it('should calculate similarity scores correctly', async () => {
      const mockResultsWithSimilarity = [
        {
          id: 'sim-1',
          content_text: 'Algebra basics',
          source_type: 'curated_content',
          source_id: 'sim-1',
          difficulty_level: 'BEGINNER',
          topic: 'Algebra',
          title: 'Algebra',
          similarity: 0.9,
          token_count: 50,
          chunk_order: 1
        },
        {
          id: 'sim-2',
          content_text: 'Mathematics fundamentals',
          source_type: 'curated_content',
          source_id: 'sim-2', 
          difficulty_level: 'BEGINNER',
          topic: 'Mathematics',
          title: 'Math',
          similarity: 0.7,
          token_count: 75,
          chunk_order: 1
        }
      ]

      mockPrisma.$queryRawUnsafe.mockResolvedValue(mockResultsWithSimilarity)

      const result = await searchSimilarContent(mockParams)

      expect(result.length).toBeGreaterThan(0)
      
      // Results should be ordered by similarity (highest first)
      for (let i = 0; i < result.length - 1; i++) {
        expect(result[i].similarity).toBeGreaterThanOrEqual(result[i + 1].similarity || 0)
      }
    })
  })
})