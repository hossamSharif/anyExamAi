import { prisma } from '@/lib/prisma'

export interface SearchSimilarContentParams {
  topics: string[]
  requiredChunks: {
    easy: number
    medium: number  
    hard: number
  }
  diversityThreshold: number
  maxChunksPerTopic: number
}

export interface RelevantContentChunk {
  id: string
  content_text: string
  source_type: string
  source_id: string | null
  difficulty_level: string | null
  topic: string | null
  title: string | null
  similarity: number | null
  token_count: number
  chunk_order: number
}

/**
 * Search for relevant content chunks using vector similarity search with pgvector
 * Implements diversity algorithms and difficulty-based filtering
 */
export async function searchSimilarContent({
  topics,
  requiredChunks,
  diversityThreshold,
  maxChunksPerTopic
}: SearchSimilarContentParams): Promise<RelevantContentChunk[]> {
  try {
    // Step 1: Create search embeddings for each topic
    const topicEmbeddings = await generateTopicEmbeddings(topics)
    
    // Step 2: Search for chunks using vector similarity for each topic
    const chunksByTopic: RelevantContentChunk[][] = []
    
    for (let i = 0; i < topics.length; i++) {
      const topic = topics[i]
      const embedding = topicEmbeddings[i]
      
      // Search curated content with embeddings
      const curatedChunks = await searchCuratedContent(topic, embedding, maxChunksPerTopic)
      
      // Search content chunks with embeddings  
      const contentChunks = await searchContentChunks(topic, embedding, maxChunksPerTopic)
      
      // Combine and deduplicate results
      const combinedChunks = [...curatedChunks, ...contentChunks]
      const uniqueChunks = deduplicateChunks(combinedChunks)
      
      chunksByTopic.push(uniqueChunks)
    }
    
    // Step 3: Flatten and apply diversity filtering
    const allChunks = chunksByTopic.flat()
    const diverseChunks = applyDiversityFiltering(allChunks, diversityThreshold)
    
    // Step 4: Apply difficulty-based selection
    const balancedChunks = selectByDifficulty(diverseChunks, requiredChunks)
    
    // Step 5: Final ranking and sorting
    const rankedChunks = rankChunksByQuality(balancedChunks)
    
    return rankedChunks
  } catch (error) {
    console.error('Vector search error:', error)
    // Fallback to keyword-based search
    return await fallbackKeywordSearch(topics, requiredChunks)
  }
}

/**
 * Generate embeddings for search topics
 * In a real implementation, this would call an embedding service like OpenAI
 */
async function generateTopicEmbeddings(topics: string[]): Promise<number[][]> {
  // Placeholder: Return dummy embeddings for development
  // In production, integrate with OpenAI embeddings API
  return topics.map(() => Array(1536).fill(0).map(() => Math.random()))
}

/**
 * Search curated content using vector similarity
 */
async function searchCuratedContent(
  topic: string, 
  embedding: number[], 
  limit: number
): Promise<RelevantContentChunk[]> {
  try {
    // Use raw SQL for pgvector similarity search
    const query = `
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
        cc.chunk_index as chunk_order
      FROM curated_content cc
      WHERE cc.embedding IS NOT NULL
        AND (
          LOWER(cc.topic) LIKE LOWER($2) OR 
          LOWER(cc.subject) LIKE LOWER($2) OR
          LOWER(cc.title) LIKE LOWER($2)
        )
      ORDER BY cc.embedding <=> $1::vector ASC
      LIMIT $3
    `
    
    const searchPattern = `%${topic}%`
    const result = await prisma.$queryRawUnsafe<any[]>(
      query, 
      `[${embedding.join(',')}]`, 
      searchPattern, 
      limit
    )
    
    return result.map(row => ({
      id: row.id,
      content_text: row.content_text,
      source_type: row.source_type,
      source_id: row.source_id,
      difficulty_level: row.difficulty_level,
      topic: row.topic,
      title: row.title,
      similarity: row.similarity,
      token_count: row.token_count,
      chunk_order: row.chunk_order
    }))
  } catch (error) {
    console.error('Error searching curated content:', error)
    return []
  }
}

/**
 * Search content chunks using vector similarity
 */
async function searchContentChunks(
  topic: string,
  embedding: number[],
  limit: number
): Promise<RelevantContentChunk[]> {
  try {
    const query = `
      SELECT 
        cc.id,
        cc.content_text,
        cc.source_type,
        COALESCE(cc.document_id, cc.curated_content_id) as source_id,
        cur.difficulty_level,
        cur.topic,
        cur.title,
        1 - (cc.embedding <=> $1::vector) as similarity,
        cc.token_count,
        cc.chunk_order
      FROM content_chunks cc
      LEFT JOIN curated_content cur ON cc.curated_content_id = cur.id
      WHERE cc.embedding IS NOT NULL
        AND (
          LOWER(cc.content_text) LIKE LOWER($2) OR
          LOWER(cur.topic) LIKE LOWER($2) OR
          LOWER(cur.subject) LIKE LOWER($2)
        )
      ORDER BY cc.embedding <=> $1::vector ASC
      LIMIT $3
    `
    
    const searchPattern = `%${topic}%`
    const result = await prisma.$queryRawUnsafe<any[]>(
      query,
      `[${embedding.join(',')}]`,
      searchPattern,
      limit
    )
    
    return result.map(row => ({
      id: row.id,
      content_text: row.content_text,
      source_type: row.source_type,
      source_id: row.source_id,
      difficulty_level: row.difficulty_level,
      topic: row.topic,
      title: row.title,
      similarity: row.similarity,
      token_count: row.token_count,
      chunk_order: row.chunk_order
    }))
  } catch (error) {
    console.error('Error searching content chunks:', error)
    return []
  }
}

/**
 * Remove duplicate chunks based on content similarity
 */
function deduplicateChunks(chunks: RelevantContentChunk[]): RelevantContentChunk[] {
  const uniqueChunks: RelevantContentChunk[] = []
  const seen = new Set<string>()
  
  for (const chunk of chunks) {
    // Create a simple hash of the content
    const contentHash = chunk.content_text.substring(0, 100).toLowerCase().replace(/\s+/g, '')
    
    if (!seen.has(contentHash)) {
      seen.add(contentHash)
      uniqueChunks.push(chunk)
    }
  }
  
  return uniqueChunks
}

/**
 * Apply diversity filtering to avoid similar content chunks
 */
function applyDiversityFiltering(
  chunks: RelevantContentChunk[], 
  threshold: number
): RelevantContentChunk[] {
  const diverseChunks: RelevantContentChunk[] = []
  
  for (const chunk of chunks) {
    let isDiverse = true
    
    for (const existingChunk of diverseChunks) {
      const similarity = calculateTextSimilarity(chunk.content_text, existingChunk.content_text)
      if (similarity > threshold) {
        isDiverse = false
        break
      }
    }
    
    if (isDiverse) {
      diverseChunks.push(chunk)
    }
  }
  
  return diverseChunks
}

/**
 * Select chunks based on difficulty distribution requirements
 */
function selectByDifficulty(
  chunks: RelevantContentChunk[],
  requiredChunks: { easy: number; medium: number; hard: number }
): RelevantContentChunk[] {
  const chunksByDifficulty = {
    easy: chunks.filter(c => 
      c.difficulty_level === 'BEGINNER' || c.difficulty_level === 'beginner' || c.difficulty_level === 'easy'
    ),
    medium: chunks.filter(c => 
      c.difficulty_level === 'INTERMEDIATE' || c.difficulty_level === 'intermediate' || c.difficulty_level === 'medium'
    ),
    hard: chunks.filter(c => 
      c.difficulty_level === 'ADVANCED' || c.difficulty_level === 'advanced' || c.difficulty_level === 'hard'
    )
  }
  
  const selectedChunks: RelevantContentChunk[] = []
  
  // Select required chunks for each difficulty level
  Object.entries(requiredChunks).forEach(([difficulty, count]) => {
    const availableChunks = chunksByDifficulty[difficulty as keyof typeof chunksByDifficulty]
    const sortedChunks = availableChunks
      .sort((a, b) => (b.similarity || 0) - (a.similarity || 0))
      .slice(0, count)
    
    selectedChunks.push(...sortedChunks)
  })
  
  return selectedChunks
}

/**
 * Rank chunks by quality metrics
 */
function rankChunksByQuality(chunks: RelevantContentChunk[]): RelevantContentChunk[] {
  return chunks.sort((a, b) => {
    // Primary sort: similarity score
    const similarityDiff = (b.similarity || 0) - (a.similarity || 0)
    if (Math.abs(similarityDiff) > 0.1) {
      return similarityDiff
    }
    
    // Secondary sort: content length (prefer substantial content)
    const lengthDiff = b.content_text.length - a.content_text.length
    if (Math.abs(lengthDiff) > 200) {
      return lengthDiff > 0 ? 1 : -1
    }
    
    // Tertiary sort: prefer curated content over user documents
    if (a.source_type !== b.source_type) {
      return a.source_type === 'curated_content' ? -1 : 1
    }
    
    return 0
  })
}

/**
 * Calculate text similarity using Jaccard coefficient
 */
function calculateTextSimilarity(text1: string, text2: string): number {
  const words1 = new Set(text1.toLowerCase().split(/\s+/))
  const words2 = new Set(text2.toLowerCase().split(/\s+/))
  
  const intersection = new Set([...words1].filter(x => words2.has(x)))
  const union = new Set([...words1, ...words2])
  
  return union.size > 0 ? intersection.size / union.size : 0
}

/**
 * Fallback keyword search when vector search fails
 */
async function fallbackKeywordSearch(
  topics: string[],
  requiredChunks: { easy: number; medium: number; hard: number }
): Promise<RelevantContentChunk[]> {
  console.warn('Falling back to keyword search')
  
  const chunks: RelevantContentChunk[] = []
  
  for (const topic of topics) {
    // Search curated content
    const curatedContent = await prisma.curated_content.findMany({
      where: {
        OR: [
          { topic: { contains: topic, mode: 'insensitive' } },
          { subject: { contains: topic, mode: 'insensitive' } },
          { title: { contains: topic, mode: 'insensitive' } },
          { content_text: { contains: topic, mode: 'insensitive' } }
        ]
      },
      take: 10,
      orderBy: { created_at: 'desc' }
    })
    
    // Transform to RelevantContentChunk format
    const transformedChunks = curatedContent.map(content => ({
      id: content.id,
      content_text: content.content_text,
      source_type: 'curated_content',
      source_id: content.id,
      difficulty_level: content.difficulty_level,
      topic: content.topic,
      title: content.title,
      similarity: 0.5, // Default similarity for keyword match
      token_count: Math.floor(content.content_text.length / 4),
      chunk_order: content.chunk_index
    }))
    
    chunks.push(...transformedChunks)
  }
  
  return selectByDifficulty(chunks, requiredChunks)
}