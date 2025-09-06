import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Database Schema Validation', () => {
  const schemaPath = path.join(process.cwd(), 'prisma', 'schema.prisma');
  let schemaContent: string;

  beforeAll(() => {
    expect(fs.existsSync(schemaPath)).toBe(true);
    schemaContent = fs.readFileSync(schemaPath, 'utf-8');
  });

  describe('Core Models', () => {
    it('should have all required models defined', () => {
      const requiredModels = [
        'users',
        'documents',
        'curated_content',
        'content_chunks',
        'exams',
        'exam_questions',
        'exam_attempts',
        'student_answers'
      ];

      requiredModels.forEach(model => {
        expect(schemaContent).toContain(`model ${model}`);
      });
    });

    it('should have pgvector extension configured', () => {
      expect(schemaContent).toContain('extensions = [vector]');
      expect(schemaContent).toContain('vector(1536)');
    });

    it('should have proper preview features', () => {
      expect(schemaContent).toContain('previewFeatures = ["postgresqlExtensions"]');
    });
  });

  describe('User Model', () => {
    it('should have all required user fields', () => {
      const userFields = [
        'id',
        'auth_id',
        'email',
        'name',
        'subscription_tier',
        'last_active',
        'created_at',
        'updated_at'
      ];

      userFields.forEach(field => {
        expect(schemaContent).toMatch(new RegExp(`\\s+${field}\\s+`));
      });
    });

    it('should have unique constraints on auth_id and email', () => {
      expect(schemaContent).toContain('auth_id           String   @unique');
      expect(schemaContent).toContain('email             String   @unique');
    });
  });

  describe('Document Model', () => {
    it('should have all required document fields', () => {
      const documentFields = [
        'filename',
        'file_type',
        'processing_status',
        'storage_path',
        'file_size_mb',
        'content_chunks',
        'processing_started_at',
        'processing_completed_at',
        'error_message'
      ];

      documentFields.forEach(field => {
        expect(schemaContent).toMatch(new RegExp(`\\s+${field}\\s+`));
      });
    });
  });

  describe('Vector Fields', () => {
    it('should have embedding fields in content_chunks and curated_content', () => {
      expect(schemaContent).toContain('embedding          Unsupported("vector(1536)")');
      expect(schemaContent.match(/embedding.*vector\(1536\)/g)).toHaveLength(2);
    });

    it('should have vector indexes defined', () => {
      expect(schemaContent).toContain('content_chunks_embedding_idx');
      expect(schemaContent).toContain('curated_content_embedding_idx');
    });
  });

  describe('Relationships', () => {
    it('should have proper foreign key relationships', () => {
      const relationships = [
        'documents.*@relation.*user_id.*id',
        'content_chunks.*@relation.*document_id.*id',
        'content_chunks.*@relation.*curated_content_id.*id',
        'exams.*@relation.*user_id.*id',
        'exam_questions.*@relation.*exam_id.*id',
        'exam_attempts.*@relation.*user_id.*id',
        'exam_attempts.*@relation.*exam_id.*id',
        'student_answers.*@relation.*exam_attempt_id.*id'
      ];

      relationships.forEach(relationship => {
        expect(schemaContent).toMatch(new RegExp(relationship, 's'));
      });
    });

    it('should have proper cascade deletion rules', () => {
      expect(schemaContent).toContain('onDelete: Cascade');
    });
  });

  describe('Exam Models', () => {
    it('should have all exam-related fields', () => {
      const examFields = [
        'content_source',
        'question_count',
        'estimated_duration_minutes',
        'generation_prompt',
        'source_content_ids',
        'is_active'
      ];

      examFields.forEach(field => {
        expect(schemaContent).toMatch(new RegExp(`\\s+${field}\\s+`));
      });
    });

    it('should have question fields with proper types', () => {
      expect(schemaContent).toContain('question_text         String   @db.Text');
      expect(schemaContent).toContain('multiple_choice_options Json?');
      expect(schemaContent).toContain('difficulty_level      String');
      expect(schemaContent).toContain('points_possible       Int');
    });

    it('should have exam attempt tracking fields', () => {
      const attemptFields = [
        'score_percentage',
        'points_earned',
        'points_possible',
        'time_spent_minutes'
      ];

      attemptFields.forEach(field => {
        expect(schemaContent).toMatch(new RegExp(`\\s+${field}\\s+`));
      });
    });
  });

  describe('Constraints and Indexes', () => {
    it('should have unique constraints where needed', () => {
      expect(schemaContent).toContain('@@unique([user_id, exam_id, started_at])');
      expect(schemaContent).toContain('@@unique([exam_attempt_id, question_id])');
    });

    it('should have proper table mappings', () => {
      const tableMappings = [
        '@@map("users")',
        '@@map("documents")',
        '@@map("curated_content")',
        '@@map("content_chunks")',
        '@@map("exams")',
        '@@map("exam_questions")',
        '@@map("exam_attempts")',
        '@@map("student_answers")'
      ];

      tableMappings.forEach(mapping => {
        expect(schemaContent).toContain(mapping);
      });
    });
  });
});