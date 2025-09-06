require('dotenv').config({ path: '.env.local' });
const { Client } = require('pg');

async function main() {
  console.log('Database URL:', process.env.DATABASE_URL ? 'Found' : 'Not found');
  
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('🌱 Starting database seeding with raw SQL...');
    
    // Clean up existing data
    console.log('🧹 Cleaning up existing data...');
    await client.query('DELETE FROM student_answers');
    await client.query('DELETE FROM exam_attempts');
    await client.query('DELETE FROM exam_questions');
    await client.query('DELETE FROM exams');
    await client.query('DELETE FROM content_chunks');
    await client.query('DELETE FROM curated_content');
    await client.query('DELETE FROM documents');
    await client.query('DELETE FROM users');

    // Create sample users
    console.log('👥 Creating sample users...');
    await client.query(`
      INSERT INTO users (id, auth_id, email, name, subscription_tier, created_at, updated_at)
      VALUES 
        ('user1', '123e4567-e89b-12d3-a456-426614174000', 'student@example.com', 'Test Student', 'free', NOW(), NOW()),
        ('user2', '123e4567-e89b-12d3-a456-426614174001', 'premium@example.com', 'Premium Student', 'premium', NOW(), NOW())
    `);

    // Create sample documents
    console.log('📄 Creating sample documents...');
    await client.query(`
      INSERT INTO documents (id, user_id, filename, file_type, processing_status, storage_path, file_size_mb, content_chunks, processing_started_at, processing_completed_at, created_at)
      VALUES 
        ('doc1', 'user1', 'intro-to-algorithms.pdf', 'pdf', 'completed', '/uploads/user1/intro-to-algorithms.pdf', 2.5, 3, '2025-09-01T10:00:00Z', '2025-09-01T10:05:00Z', NOW()),
        ('doc2', 'user2', 'calculus-notes.pdf', 'pdf', 'processing', '/uploads/user2/calculus-notes.pdf', 1.8, 0, NOW(), NULL, NOW())
    `);

    // Create curated content
    console.log('📚 Creating sample curated content...');
    await client.query(`
      INSERT INTO curated_content (id, subject, topic, title, content_text, source_attribution, difficulty_level, chunk_index, created_at, last_updated)
      VALUES 
        ('curated1', 'Computer Science', 'Data Structures', 'Introduction to Arrays', 'An array is a collection of elements stored in contiguous memory locations. Arrays provide constant-time access to elements by index and are fundamental data structures in computer science.', 'CS101 Textbook', 'beginner', 0, NOW(), NOW()),
        ('curated2', 'Mathematics', 'Calculus', 'Derivatives and Limits', 'The derivative of a function represents the rate of change at any given point. It is defined as the limit of the difference quotient as the interval approaches zero.', 'Calculus: Early Transcendentals', 'intermediate', 0, NOW(), NOW()),
        ('curated3', 'Physics', 'Mechanics', 'Newton''s Laws of Motion', 'Newton''s first law states that an object at rest stays at rest and an object in motion stays in motion unless acted upon by an external force. This is also known as the law of inertia.', 'Physics Principles and Problems', 'beginner', 0, NOW(), NOW())
    `);

    // Create content chunks
    console.log('🧩 Creating content chunks...');
    await client.query(`
      INSERT INTO content_chunks (id, source_type, document_id, curated_content_id, content_text, chunk_order, token_count, created_at)
      VALUES 
        ('chunk1', 'document', 'doc1', NULL, 'Algorithms are step-by-step procedures for solving computational problems. They must be finite, unambiguous, and effective.', 0, 25, NOW()),
        ('chunk2', 'document', 'doc1', NULL, 'Big O notation describes the asymptotic behavior of algorithms. O(n) represents linear time complexity, while O(log n) represents logarithmic time.', 1, 30, NOW()),
        ('chunk3', 'document', 'doc1', NULL, 'Sorting algorithms include bubble sort, merge sort, and quicksort. Merge sort has O(n log n) time complexity and is stable.', 2, 28, NOW()),
        ('chunk4', 'curated_content', NULL, 'curated1', 'An array is a collection of elements stored in contiguous memory locations. Arrays provide constant-time access to elements by index and are fundamental data structures in computer science.', 0, 35, NOW()),
        ('chunk5', 'curated_content', NULL, 'curated2', 'The derivative of a function represents the rate of change at any given point. It is defined as the limit of the difference quotient as the interval approaches zero.', 0, 40, NOW())
    `);

    // Create exams
    console.log('📝 Creating sample exams...');
    await client.query(`
      INSERT INTO exams (id, user_id, title, content_source, question_count, estimated_duration_minutes, generation_prompt, source_content_ids, is_active, created_at)
      VALUES 
        ('exam1', 'user1', 'Data Structures Fundamentals', 'document', 5, 30, 'Generate questions about arrays, time complexity, and basic data structures', '["doc1"]', true, NOW()),
        ('exam2', 'user2', 'Calculus Basics', 'curated_content', 3, 20, 'Create questions about derivatives and limits', '["curated2"]', true, NOW())
    `);

    // Create questions
    console.log('❓ Creating sample questions...');
    await client.query(`
      INSERT INTO exam_questions (id, exam_id, question_text, question_type, correct_answer, multiple_choice_options, explanation, difficulty_level, source_chunk_id, points_possible, order_index, created_at)
      VALUES 
        ('q1', 'exam1', 'What is the time complexity of accessing an element in an array by index?', 'multiple_choice', 'O(1)', '["O(1)", "O(n)", "O(log n)", "O(n²)"]', 'Arrays provide constant-time access to elements by index because they are stored in contiguous memory locations.', 'easy', 'chunk1', 2, 0, NOW()),
        ('q2', 'exam1', 'Which sorting algorithm has O(n log n) time complexity and is stable?', 'multiple_choice', 'Merge sort', '["Bubble sort", "Quick sort", "Merge sort", "Selection sort"]', 'Merge sort divides the array recursively and merges sorted subarrays, maintaining stability.', 'medium', 'chunk3', 3, 1, NOW()),
        ('q3', 'exam2', 'What does the derivative of a function represent?', 'multiple_choice', 'Rate of change at a point', '["Area under the curve", "Rate of change at a point", "Maximum value", "Average value"]', 'The derivative represents the instantaneous rate of change of the function at any given point.', 'medium', 'chunk5', 2, 0, NOW())
    `);

    // Create exam attempts
    console.log('✅ Creating sample exam attempts...');
    await client.query(`
      INSERT INTO exam_attempts (id, user_id, exam_id, status, score_percentage, points_earned, points_possible, time_spent_minutes, started_at, completed_at)
      VALUES 
        ('attempt1', 'user1', 'exam1', 'completed', 85.0, 4.0, 5.0, 25, '2025-09-02T09:00:00Z', '2025-09-02T09:25:00Z'),
        ('attempt2', 'user2', 'exam2', 'in_progress', NULL, NULL, 2.0, 10, NOW(), NULL)
    `);

    // Create student answers
    console.log('💬 Creating sample student answers...');
    await client.query(`
      INSERT INTO student_answers (id, exam_attempt_id, question_id, user_answer, is_correct, points_earned, answered_at)
      VALUES 
        ('answer1', 'attempt1', 'q1', 'O(1)', true, 2.0, NOW()),
        ('answer2', 'attempt1', 'q2', 'Quick sort', false, 0.0, NOW())
    `);

    console.log('✨ Database seeding completed successfully!');
    
  } catch (error) {
    console.error('❌ Error during seeding:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();