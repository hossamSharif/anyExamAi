import { describe, it, expect, vi, beforeEach, Mock } from 'vitest'
import { ExamGenerationService } from '@/lib/services/exam-generator'
import type { ExamConfiguration } from '@/types/exam-configuration'
import type { RelevantContentChunk } from '@/lib/services/vector-search'

// Mock Anthropic SDK
vi.mock('@anthropic-ai/sdk', () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      messages: {
        create: vi.fn()
      }
    }))
  }
})

describe('ExamGenerationService', () => {
  let examGenerationService: ExamGenerationService
  let mockProgressCallback: Mock
  
  const mockConfiguration: ExamConfiguration = {
    questionCount: 10,
    estimatedDurationMinutes: 15,
    difficultyDistribution: {
      easy: 40,
      medium: 40,
      hard: 20
    },
    questionTypePreferences: {
      multipleChoice: true,
      shortAnswer: true,
      essay: false
    },
    selectedTopics: ['Mathematics', 'Algebra']
  }

  const mockContentChunks: RelevantContentChunk[] = [
    {
      id: 'chunk-1',
      content_text: 'Linear equations are mathematical statements that show equality between two expressions. They can be solved using various methods including substitution and elimination.',
      source_type: 'curated_content',
      source_id: 'content-1',
      difficulty_level: 'BEGINNER',
      topic: 'Algebra',
      title: 'Linear Equations',
      similarity: 0.85,
      token_count: 120,
      chunk_order: 1
    },
    {
      id: 'chunk-2',
      content_text: 'Quadratic equations are polynomial equations of degree 2. The standard form is ax² + bx + c = 0. They can be solved using the quadratic formula.',
      source_type: 'curated_content',
      source_id: 'content-2',
      difficulty_level: 'INTERMEDIATE',
      topic: 'Algebra',
      title: 'Quadratic Equations',
      similarity: 0.8,
      token_count: 150,
      chunk_order: 1
    },
    {
      id: 'chunk-3',
      content_text: 'Complex analysis involves the study of functions of complex numbers. This includes topics like analytic continuation and residue theory.',
      source_type: 'curated_content',
      source_id: 'content-3',
      difficulty_level: 'ADVANCED',
      topic: 'Mathematics',
      title: 'Complex Analysis',
      similarity: 0.75,
      token_count: 180,
      chunk_order: 1
    }
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    mockProgressCallback = vi.fn()
    examGenerationService = new ExamGenerationService(mockProgressCallback)
    
    // Set up environment variable for testing
    process.env.ANTHROPIC_API_KEY = 'test-api-key'
  })

  describe('generateExam', () => {
    it('should generate exam with correct structure', async () => {
      // Mock Claude API response
      const mockAnthropicResponse = {
        content: [{
          text: JSON.stringify({
            question_text: 'What is the standard form of a linear equation?',
            correct_answer: 'ax + b = 0',
            explanation: 'The standard form represents a linear equation with one variable.',
            key_concepts: ['linear equations', 'standard form'],
            quality_notes: 'Clear and focused question'
          })
        }],
        usage: {
          input_tokens: 100,
          output_tokens: 50
        }
      }

      const mockAnthropicClient = {
        messages: {
          create: vi.fn().mockResolvedValue(mockAnthropicResponse)
        }
      }

      // Mock the Anthropic constructor to return the mock client
      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      const result = await examGenerationService.generateExam(mockConfiguration, mockContentChunks)

      expect(result).toBeDefined()
      expect(result.questions).toBeDefined()
      expect(Array.isArray(result.questions)).toBe(true)
      expect(result.metadata).toBeDefined()
      expect(result.metadata.totalGenerated).toBeGreaterThan(0)
    })

    it('should call progress callback during generation', async () => {
      // Mock Claude API response
      const mockAnthropicResponse = {
        content: [{
          text: JSON.stringify({
            question_text: 'Test question?',
            correct_answer: 'Test answer',
            explanation: 'Test explanation'
          })
        }],
        usage: { input_tokens: 10, output_tokens: 10 }
      }

      const mockAnthropicClient = {
        messages: { create: vi.fn().mockResolvedValue(mockAnthropicResponse) }
      }

      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      await examGenerationService.generateExam(mockConfiguration, mockContentChunks)

      expect(mockProgressCallback).toHaveBeenCalled()
      
      // Check that progress updates were called
      const progressCalls = mockProgressCallback.mock.calls
      expect(progressCalls.length).toBeGreaterThan(0)
      
      // Verify progress structure
      progressCalls.forEach(call => {
        const progress = call[0]
        expect(progress).toHaveProperty('currentStep')
        expect(progress).toHaveProperty('stepProgress')
        expect(progress).toHaveProperty('overallProgress')
        expect(progress).toHaveProperty('message')
        expect(progress).toHaveProperty('questionsGenerated')
        expect(progress).toHaveProperty('errors')
      })
    })

    it('should handle API errors gracefully', async () => {
      // Mock API failure
      const mockAnthropicClient = {
        messages: {
          create: vi.fn().mockRejectedValue(new Error('API rate limit exceeded'))
        }
      }

      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      await expect(
        examGenerationService.generateExam(mockConfiguration, mockContentChunks)
      ).rejects.toThrow()
    })

    it('should validate configuration before generation', async () => {
      // Test with empty content chunks
      await expect(
        examGenerationService.generateExam(mockConfiguration, [])
      ).rejects.toThrow('No content chunks provided')

      // Test without API key
      delete process.env.ANTHROPIC_API_KEY
      
      await expect(
        examGenerationService.generateExam(mockConfiguration, mockContentChunks)
      ).rejects.toThrow('Claude API key not configured')
    })

    it('should distribute questions according to difficulty requirements', async () => {
      const mockAnthropicResponse = {
        content: [{
          text: JSON.stringify({
            question_text: 'Test question?',
            correct_answer: 'Test answer',
            explanation: 'Test explanation'
          })
        }],
        usage: { input_tokens: 10, output_tokens: 10 }
      }

      const mockAnthropicClient = {
        messages: { create: vi.fn().mockResolvedValue(mockAnthropicResponse) }
      }

      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      const result = await examGenerationService.generateExam(mockConfiguration, mockContentChunks)

      // Check that questions were distributed across difficulty levels
      expect(result.metadata.difficultyDistribution).toBeDefined()
      expect(result.metadata.difficultyDistribution.EASY).toBeDefined()
      expect(result.metadata.difficultyDistribution.MEDIUM).toBeDefined()
      expect(result.metadata.difficultyDistribution.HARD).toBeDefined()
    })

    it('should respect question type preferences', async () => {
      const multipleChoiceResponse = {
        content: [{
          text: JSON.stringify({
            question_text: 'Which of the following is correct?',
            correct_answer: 'A) Option A',
            multiple_choice_options: ['A) Option A', 'B) Option B', 'C) Option C', 'D) Option D'],
            explanation: 'Option A is correct because...'
          })
        }],
        usage: { input_tokens: 10, output_tokens: 10 }
      }

      const mockAnthropicClient = {
        messages: { create: vi.fn().mockResolvedValue(multipleChoiceResponse) }
      }

      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      const result = await examGenerationService.generateExam(mockConfiguration, mockContentChunks)

      // Check that question types are distributed according to preferences
      expect(result.metadata.typeDistribution).toBeDefined()
      
      // Should have multiple choice and short answer questions, but no essay
      const hasMultipleChoice = result.metadata.typeDistribution.MULTIPLE_CHOICE > 0
      const hasShortAnswer = result.metadata.typeDistribution.SHORT_ANSWER >= 0
      const hasEssay = result.metadata.typeDistribution.ESSAY || 0
      
      expect(hasMultipleChoice || hasShortAnswer).toBe(true)
      expect(hasEssay).toBe(0) // Essay is disabled in mock config
    })

    it('should calculate quality scores for generated questions', async () => {
      const highQualityResponse = {
        content: [{
          text: JSON.stringify({
            question_text: 'What is the quadratic formula and when is it used to solve equations?',
            correct_answer: 'The quadratic formula is x = (-b ± √(b² - 4ac)) / 2a, used to solve ax² + bx + c = 0',
            explanation: 'The quadratic formula provides a systematic method to find roots of any quadratic equation, especially when factoring is difficult.',
            key_concepts: ['quadratic formula', 'quadratic equations'],
            quality_notes: 'Comprehensive question covering both formula and application'
          })
        }],
        usage: { input_tokens: 20, output_tokens: 30 }
      }

      const mockAnthropicClient = {
        messages: { create: vi.fn().mockResolvedValue(highQualityResponse) }
      }

      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      const result = await examGenerationService.generateExam(mockConfiguration, mockContentChunks)

      expect(result.metadata.averageQualityScore).toBeDefined()
      expect(result.metadata.averageQualityScore).toBeGreaterThan(0)
      expect(result.metadata.averageQualityScore).toBeLessThanOrEqual(1)

      // Individual questions should have quality scores
      result.questions.forEach(question => {
        expect(question.quality_score).toBeDefined()
        expect(question.quality_score).toBeGreaterThan(0)
        expect(question.quality_score).toBeLessThanOrEqual(1)
      })
    })

    it('should track token usage', async () => {
      const mockResponse = {
        content: [{ text: '{"question_text":"Test?","correct_answer":"Test"}' }],
        usage: { input_tokens: 100, output_tokens: 50 }
      }

      const mockAnthropicClient = {
        messages: { create: vi.fn().mockResolvedValue(mockResponse) }
      }

      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      const result = await examGenerationService.generateExam(mockConfiguration, mockContentChunks)

      expect(result.metadata.tokensUsed).toBeDefined()
      expect(result.metadata.tokensUsed).toBeGreaterThan(0)
    })

    it('should filter out low-quality questions', async () => {
      // Mock a mix of high and low quality responses
      let callCount = 0
      const mockResponses = [
        // High quality question
        {
          content: [{
            text: JSON.stringify({
              question_text: 'Explain the relationship between linear and quadratic equations in algebraic problem solving.',
              correct_answer: 'Linear equations are first-degree while quadratic are second-degree, requiring different solution methods.',
              explanation: 'This demonstrates understanding of polynomial degrees and solution strategies.'
            })
          }],
          usage: { input_tokens: 50, output_tokens: 25 }
        },
        // Low quality question (too short, no explanation)
        {
          content: [{
            text: JSON.stringify({
              question_text: 'What?',
              correct_answer: 'Yes'
            })
          }],
          usage: { input_tokens: 10, output_tokens: 5 }
        }
      ]

      const mockAnthropicClient = {
        messages: {
          create: vi.fn().mockImplementation(() => {
            const response = mockResponses[callCount % mockResponses.length]
            callCount++
            return Promise.resolve(response)
          })
        }
      }

      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      const result = await examGenerationService.generateExam(mockConfiguration, mockContentChunks)

      // Should filter out very low quality questions
      result.questions.forEach(question => {
        expect(question.quality_score).toBeGreaterThan(0.4) // Quality threshold
        expect(question.question_text.length).toBeGreaterThan(10)
      })
    })
  })

  describe('question validation', () => {
    it('should validate multiple choice questions have 4 options', async () => {
      const invalidMCResponse = {
        content: [{
          text: JSON.stringify({
            question_text: 'What is 2+2?',
            correct_answer: 'A) 4',
            multiple_choice_options: ['A) 4', 'B) 5'], // Only 2 options instead of 4
            explanation: 'Basic arithmetic'
          })
        }],
        usage: { input_tokens: 10, output_tokens: 10 }
      }

      const mockAnthropicClient = {
        messages: { create: vi.fn().mockResolvedValue(invalidMCResponse) }
      }

      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      // Configure for multiple choice only
      const mcConfig = {
        ...mockConfiguration,
        questionTypePreferences: {
          multipleChoice: true,
          shortAnswer: false,
          essay: false
        }
      }

      const result = await examGenerationService.generateExam(mcConfig, mockContentChunks)

      // Should filter out invalid multiple choice questions
      result.questions.forEach(question => {
        if (question.question_type === 'MULTIPLE_CHOICE') {
          expect(question.multiple_choice_options).toBeDefined()
          expect(question.multiple_choice_options?.length).toBe(4)
        }
      })
    })
  })

  describe('error handling', () => {
    it('should handle malformed JSON responses from Claude', async () => {
      const malformedResponse = {
        content: [{ text: 'This is not valid JSON {malformed}' }],
        usage: { input_tokens: 10, output_tokens: 10 }
      }

      const mockAnthropicClient = {
        messages: { create: vi.fn().mockResolvedValue(malformedResponse) }
      }

      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      const result = await examGenerationService.generateExam(mockConfiguration, mockContentChunks)

      // Should handle gracefully and potentially have fewer questions
      expect(result).toBeDefined()
      expect(result.questions).toBeDefined()
      // May have 0 questions due to parsing failures, which should be acceptable
    })

    it('should retry on temporary API failures', async () => {
      let attemptCount = 0
      const mockAnthropicClient = {
        messages: {
          create: vi.fn().mockImplementation(() => {
            attemptCount++
            if (attemptCount === 1) {
              throw new Error('Rate limit exceeded')
            }
            return Promise.resolve({
              content: [{ text: '{"question_text":"Test?","correct_answer":"Test"}' }],
              usage: { input_tokens: 10, output_tokens: 10 }
            })
          })
        }
      }

      const AnthropicMock = await import('@anthropic-ai/sdk')
      vi.mocked(AnthropicMock.default).mockImplementation(() => mockAnthropicClient as any)

      // Should handle the initial failure and still complete generation
      const result = await examGenerationService.generateExam(mockConfiguration, mockContentChunks)
      expect(result).toBeDefined()
    })
  })
})