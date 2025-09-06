import { prisma } from '@/lib/prisma'
import type { RelevantContentChunk } from './vector-search'

// Cache for vector search results
const searchCache = new Map<string, {
  result: RelevantContentChunk[]
  timestamp: number
  hits: number
}>()

const CACHE_TTL = 5 * 60 * 1000 // 5 minutes
const MAX_CACHE_SIZE = 1000

export interface OptimizedSearchParams {
  topics: string[]
  requiredChunks: {
    easy: number
    medium: number  
    hard: number
  }
  diversityThreshold: number
  maxChunksPerTopic: number
  useCache?: boolean
  searchThreshold?: number
}

/**
 * Optimized vector similarity search with caching and performance improvements
 */
export async function searchSimilarContentOptimized({
  topics,
  requiredChunks,
  diversityThreshold,
  maxChunksPerTopic,
  useCache = true,
  searchThreshold = 0.7
}: OptimizedSearchParams): Promise<RelevantContentChunk[]> {
  const startTime = performance.now()
  
  try {
    // Create cache key
    const cacheKey = createCacheKey(topics, requiredChunks, diversityThreshold, maxChunksPerTopic, searchThreshold)
    
    // Check cache first
    if (useCache) {
      const cached = getCachedResult(cacheKey)
      if (cached) {
        console.log(`Vector search cache hit for topics: ${topics.join(', ')} (${performance.now() - startTime}ms)`)
        return cached
      }
    }

    // Generate embeddings for all topics in parallel
    const topicEmbeddings = await generateTopicEmbeddingsOptimized(topics)
    
    // Execute searches in parallel with connection pooling
    const searchPromises = topics.map(async (topic, index) => {
      const embedding = topicEmbeddings[index]
      
      // Use optimized single query that combines curated and chunk searches
      return await executeOptimizedVectorSearch({
        topic,
        embedding,
        limit: maxChunksPerTopic,
        threshold: searchThreshold
      })
    })

    const searchResults = await Promise.all(searchPromises)
    const allChunks = searchResults.flat()
    
    // Apply diversity filtering and difficulty selection
    const diverseChunks = applyDiversityFilteringOptimized(allChunks, diversityThreshold)
    const balancedChunks = selectByDifficultyOptimized(diverseChunks, requiredChunks)
    const rankedChunks = rankChunksByQualityOptimized(balancedChunks)
    
    // Cache the result
    if (useCache) {
      setCachedResult(cacheKey, rankedChunks)
    }
    
    const endTime = performance.now()
    console.log(`Optimized vector search completed in ${endTime - startTime}ms for ${topics.length} topics, returned ${rankedChunks.length} chunks`)
    
    return rankedChunks
    
  } catch (error) {
    console.error('Optimized vector search error:', error)
    // Fallback to basic search
    return await fallbackOptimizedSearch(topics, requiredChunks)
  }
}

/**
 * Generate embeddings with request batching optimization
 */
async function generateTopicEmbeddingsOptimized(topics: string[]): Promise<number[][]> {
  // For now, return dummy embeddings
  // In production, this would batch requests to embedding service
  return topics.map(() => Array(1536).fill(0).map(() => Math.random()))
}

/**
 * Execute optimized vector search with single query combining both tables
 */
async function executeOptimizedVectorSearch({
  topic,
  embedding,
  limit,
  threshold
}: {
  topic: string
  embedding: number[]
  limit: number
  threshold: number
}): Promise<RelevantContentChunk[]> {
  const embeddingString = `[${embedding.join(',')}]`
  const searchPattern = `%${topic}%`
  
  try {
    // Single optimized query using UNION ALL for better performance
    const query = `
      WITH vector_search AS (
        -- Search curated content
        SELECT 
          cc.id,
          cc.content_text,
          'curated_content' as source_type,
          cc.id as source_id,
          cc.difficulty_level,
          cc.topic,
          cc.title,
          1 - (cc.embedding <=> $1::vector) as similarity,
          length(cc.content_text) / 4 as token_count,
          cc.chunk_index as chunk_order,
          1 as source_priority
        FROM curated_content cc
        WHERE cc.embedding IS NOT NULL
          AND cc.validation_status IN ('VALIDATED', 'PENDING')
          AND (
            LOWER(cc.topic) LIKE LOWER($2) OR 
            LOWER(cc.subject) LIKE LOWER($2) OR
            LOWER(cc.title) LIKE LOWER($2)
          )
          AND (1 - (cc.embedding <=> $1::vector)) >= $4
        
        UNION ALL
        
        -- Search content chunks
        SELECT 
          chunk.id,
          chunk.content_text,
          chunk.source_type,
          COALESCE(chunk.document_id, chunk.curated_content_id) as source_id,
          cur.difficulty_level,
          cur.topic,
          cur.title,
          1 - (chunk.embedding <=> $1::vector) as similarity,
          chunk.token_count,
          chunk.chunk_order,
          2 as source_priority
        FROM content_chunks chunk
        LEFT JOIN curated_content cur ON chunk.curated_content_id = cur.id
        WHERE chunk.embedding IS NOT NULL
          AND (
            LOWER(chunk.content_text) LIKE LOWER($2) OR
            LOWER(cur.topic) LIKE LOWER($2) OR
            LOWER(cur.subject) LIKE LOWER($2)
          )
          AND (1 - (chunk.embedding <=> $1::vector)) >= $4
      )
      SELECT *
      FROM vector_search
      ORDER BY 
        similarity DESC,
        source_priority ASC,
        token_count DESC
      LIMIT $3
    `
    
    const result = await prisma.$queryRawUnsafe<any[]>(
      query, 
      embeddingString, 
      searchPattern, 
      limit,
      threshold
    )
    
    return result.map(row => ({
      id: row.id,
      content_text: row.content_text,
      source_type: row.source_type,
      source_id: row.source_id,
      difficulty_level: row.difficulty_level,
      topic: row.topic,
      title: row.title,
      similarity: parseFloat(row.similarity),
      token_count: parseInt(row.token_count),
      chunk_order: parseInt(row.chunk_order)
    }))
    
  } catch (error) {
    console.error('Optimized vector search query error:', error)
    throw error
  }
}

/**
 * Optimized diversity filtering using Set for O(1) lookups
 */
function applyDiversityFilteringOptimized(
  chunks: RelevantContentChunk[], 
  threshold: number
): RelevantContentChunk[] {
  if (chunks.length <= 1) return chunks
  
  const diverseChunks: RelevantContentChunk[] = []
  const contentHashes = new Set<string>()
  
  // Sort by similarity first for better results
  const sortedChunks = chunks.sort((a, b) => (b.similarity || 0) - (a.similarity || 0))
  
  for (const chunk of sortedChunks) {
    // Create content hash for fast duplicate detection
    const contentHash = createContentHash(chunk.content_text)
    
    if (!contentHashes.has(contentHash)) {
      let isDiverse = true
      
      // Only check diversity against recent additions for performance
      const recentChunks = diverseChunks.slice(-10)
      for (const existingChunk of recentChunks) {
        const similarity = calculateTextSimilarityFast(chunk.content_text, existingChunk.content_text)
        if (similarity > threshold) {
          isDiverse = false
          break
        }
      }
      
      if (isDiverse) {
        diverseChunks.push(chunk)
        contentHashes.add(contentHash)
      }
    }
  }
  
  return diverseChunks
}

/**
 * Optimized difficulty selection with pre-filtering
 */
function selectByDifficultyOptimized(
  chunks: RelevantContentChunk[],
  requiredChunks: { easy: number; medium: number; hard: number }
): RelevantContentChunk[] {
  // Pre-filter and group by difficulty for efficiency
  const chunksByDifficulty = {
    easy: [] as RelevantContentChunk[],
    medium: [] as RelevantContentChunk[],
    hard: [] as RelevantContentChunk[]
  }
  
  for (const chunk of chunks) {
    const difficulty = normalizeDifficultyLevel(chunk.difficulty_level)
    switch (difficulty) {
      case 'easy':
        chunksByDifficulty.easy.push(chunk)
        break
      case 'medium':
        chunksByDifficulty.medium.push(chunk)
        break
      case 'hard':
        chunksByDifficulty.hard.push(chunk)
        break
    }
  }
  
  // Pre-sort each difficulty group by similarity
  Object.keys(chunksByDifficulty).forEach(key => {
    chunksByDifficulty[key as keyof typeof chunksByDifficulty]
      .sort((a, b) => (b.similarity || 0) - (a.similarity || 0))
  })
  
  const selectedChunks: RelevantContentChunk[] = []
  
  // Select required chunks for each difficulty level
  Object.entries(requiredChunks).forEach(([difficulty, count]) => {
    const availableChunks = chunksByDifficulty[difficulty as keyof typeof chunksByDifficulty]
    const selectedFromDifficulty = availableChunks.slice(0, count)
    selectedChunks.push(...selectedFromDifficulty)
  })
  
  return selectedChunks
}

/**
 * Optimized ranking with efficient sorting
 */
function rankChunksByQualityOptimized(chunks: RelevantContentChunk[]): RelevantContentChunk[] {
  return chunks.sort((a, b) => {
    // Primary: similarity score (descending)
    const similarityDiff = (b.similarity || 0) - (a.similarity || 0)
    if (Math.abs(similarityDiff) > 0.05) {
      return similarityDiff
    }
    
    // Secondary: content length preference (substantial content)
    const lengthA = a.content_text.length
    const lengthB = b.content_text.length
    const optimalLength = 500
    
    const lengthScoreA = Math.abs(lengthA - optimalLength)
    const lengthScoreB = Math.abs(lengthB - optimalLength)
    
    if (Math.abs(lengthScoreA - lengthScoreB) > 100) {
      return lengthScoreA - lengthScoreB
    }
    
    // Tertiary: source type preference
    if (a.source_type !== b.source_type) {
      return a.source_type === 'curated_content' ? -1 : 1
    }
    
    return 0
  })
}

/**
 * Cache management functions
 */
function createCacheKey(
  topics: string[], 
  requiredChunks: { easy: number; medium: number; hard: number },
  diversityThreshold: number,
  maxChunksPerTopic: number,
  searchThreshold: number
): string {
  return JSON.stringify({
    topics: topics.sort(),
    requiredChunks,
    diversityThreshold,
    maxChunksPerTopic,
    searchThreshold
  })
}

function getCachedResult(key: string): RelevantContentChunk[] | null {
  const cached = searchCache.get(key)
  if (!cached) return null
  
  const now = Date.now()
  if (now - cached.timestamp > CACHE_TTL) {
    searchCache.delete(key)
    return null
  }
  
  // Update hit count and timestamp
  cached.hits++
  cached.timestamp = now
  
  return cached.result
}

function setCachedResult(key: string, result: RelevantContentChunk[]): void {
  // Clean old entries if cache is too large
  if (searchCache.size >= MAX_CACHE_SIZE) {
    cleanupCache()
  }
  
  searchCache.set(key, {
    result: [...result], // Clone to prevent mutations
    timestamp: Date.now(),
    hits: 1
  })
}

function cleanupCache(): void {
  const now = Date.now()
  const entries = Array.from(searchCache.entries())
  
  // Sort by last access time and hit count
  entries.sort(([, a], [, b]) => {
    const ageA = now - a.timestamp
    const ageB = now - b.timestamp
    const scoreA = ageA - (a.hits * 1000) // Favor frequently accessed items
    const scoreB = ageB - (b.hits * 1000)
    return scoreB - scoreA
  })
  
  // Remove oldest 20% of entries
  const toRemove = Math.floor(entries.length * 0.2)
  for (let i = 0; i < toRemove; i++) {
    searchCache.delete(entries[i][0])
  }
}

/**
 * Utility functions
 */
function createContentHash(content: string): string {
  // Simple hash function for content deduplication
  let hash = 0
  for (let i = 0; i < Math.min(content.length, 100); i++) {
    const char = content.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32-bit integer
  }
  return hash.toString()
}

function calculateTextSimilarityFast(text1: string, text2: string): number {
  // Fast similarity using first 200 characters
  const sample1 = text1.substring(0, 200).toLowerCase().split(/\s+/)
  const sample2 = text2.substring(0, 200).toLowerCase().split(/\s+/)
  
  const set1 = new Set(sample1)
  const set2 = new Set(sample2)
  
  const intersection = new Set([...set1].filter(x => set2.has(x)))
  const union = new Set([...set1, ...set2])
  
  return union.size > 0 ? intersection.size / union.size : 0
}

function normalizeDifficultyLevel(difficulty: string | null): 'easy' | 'medium' | 'hard' {
  if (!difficulty) return 'medium'
  
  const lower = difficulty.toLowerCase()
  if (lower.includes('beginner') || lower.includes('easy')) return 'easy'
  if (lower.includes('advanced') || lower.includes('hard')) return 'hard'
  return 'medium'
}

/**
 * Fallback search with basic optimization
 */
async function fallbackOptimizedSearch(
  topics: string[],
  requiredChunks: { easy: number; medium: number; hard: number }
): Promise<RelevantContentChunk[]> {
  console.warn('Using fallback optimized search')
  
  const chunks: RelevantContentChunk[] = []
  
  try {
    // Use a simpler query for fallback
    const searchPromises = topics.map(async (topic) => {
      const results = await prisma.curated_content.findMany({
        where: {
          OR: [
            { topic: { contains: topic, mode: 'insensitive' } },
            { subject: { contains: topic, mode: 'insensitive' } },
            { title: { contains: topic, mode: 'insensitive' } }
          ],
          validation_status: { in: ['VALIDATED', 'PENDING'] }
        },
        take: 10,
        orderBy: [
          { validation_status: 'desc' },
          { created_at: 'desc' }
        ]
      })
      
      return results.map(content => ({
        id: content.id,
        content_text: content.content_text,
        source_type: 'curated_content',
        source_id: content.id,
        difficulty_level: content.difficulty_level,
        topic: content.topic,
        title: content.title,
        similarity: 0.5,
        token_count: Math.floor(content.content_text.length / 4),
        chunk_order: content.chunk_index
      }))
    })
    
    const searchResults = await Promise.all(searchPromises)
    chunks.push(...searchResults.flat())
    
  } catch (error) {
    console.error('Fallback search error:', error)
  }
  
  return selectByDifficultyOptimized(chunks, requiredChunks)
}

/**
 * Cache statistics for monitoring
 */
export function getVectorSearchCacheStats() {
  const now = Date.now()
  const entries = Array.from(searchCache.entries())
  
  const totalEntries = entries.length
  const totalHits = entries.reduce((sum, [, entry]) => sum + entry.hits, 0)
  const avgAge = entries.length > 0 
    ? entries.reduce((sum, [, entry]) => sum + (now - entry.timestamp), 0) / entries.length 
    : 0
  
  return {
    totalEntries,
    totalHits,
    avgAge: Math.round(avgAge),
    cacheSize: totalEntries,
    maxCacheSize: MAX_CACHE_SIZE,
    hitRate: totalHits > 0 ? totalHits / totalEntries : 0
  }
}

/**
 * Clear cache manually
 */
export function clearVectorSearchCache(): void {
  searchCache.clear()
  console.log('Vector search cache cleared')
}