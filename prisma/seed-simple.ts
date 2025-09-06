import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting simple database seeding...');

  try {
    // Clean up existing data (be careful in production!)
    console.log('🧹 Cleaning up existing data...');
    await prisma.student_answers.deleteMany();
    await prisma.exam_attempts.deleteMany();
    await prisma.exam_questions.deleteMany();
    await prisma.exams.deleteMany();
    await prisma.content_chunks.deleteMany();
    await prisma.curated_content.deleteMany();
    await prisma.documents.deleteMany();
    await prisma.users.deleteMany();
  } catch (error) {
    console.log('Note: Some tables may not exist yet, continuing...');
  }

  // Create sample users
  console.log('👥 Creating sample users...');
  const users = await Promise.all([
    prisma.users.create({
      data: {
        id: 'user1',
        auth_id: '123e4567-e89b-12d3-a456-426614174000',
        email: 'student@example.com',
        name: 'Test Student',
        subscription_tier: 'free',
      },
    }),
    prisma.users.create({
      data: {
        id: 'user2',
        auth_id: '123e4567-e89b-12d3-a456-426614174001',
        email: 'premium@example.com',
        name: 'Premium Student',
        subscription_tier: 'premium',
      },
    }),
  ]);

  // Create sample documents
  console.log('📄 Creating sample documents...');
  const documents = await Promise.all([
    prisma.documents.create({
      data: {
        user_id: users[0].id,
        filename: 'intro-to-algorithms.pdf',
        file_type: 'pdf',
        processing_status: 'completed',
        storage_path: '/uploads/user1/intro-to-algorithms.pdf',
        file_size_mb: 2.5,
        content_chunks: 3,
        processing_started_at: new Date('2025-09-01T10:00:00Z'),
        processing_completed_at: new Date('2025-09-01T10:05:00Z'),
      },
    }),
    prisma.documents.create({
      data: {
        user_id: users[1].id,
        filename: 'calculus-notes.pdf',
        file_type: 'pdf',
        processing_status: 'processing',
        storage_path: '/uploads/user2/calculus-notes.pdf',
        file_size_mb: 1.8,
        content_chunks: 0,
        processing_started_at: new Date(),
      },
    }),
  ]);

  // Create sample curated content (without embeddings)
  console.log('📚 Creating sample curated content...');
  const curatedContent = await Promise.all([
    prisma.curated_content.create({
      data: {
        id: 'curated1',
        subject: 'Computer Science',
        topic: 'Data Structures',
        title: 'Introduction to Arrays',
        content_text: 'An array is a collection of elements stored in contiguous memory locations. Arrays provide constant-time access to elements by index and are fundamental data structures in computer science.',
        source_attribution: 'CS101 Textbook',
        difficulty_level: 'beginner',
        chunk_index: 0,
      },
    }),
    prisma.curated_content.create({
      data: {
        id: 'curated2', 
        subject: 'Mathematics',
        topic: 'Calculus',
        title: 'Derivatives and Limits',
        content_text: 'The derivative of a function represents the rate of change at any given point. It is defined as the limit of the difference quotient as the interval approaches zero.',
        source_attribution: 'Calculus: Early Transcendentals',
        difficulty_level: 'intermediate',
        chunk_index: 0,
      },
    }),
    prisma.curated_content.create({
      data: {
        id: 'curated3',
        subject: 'Physics',
        topic: 'Mechanics',
        title: 'Newton\'s Laws of Motion',
        content_text: 'Newton\'s first law states that an object at rest stays at rest and an object in motion stays in motion unless acted upon by an external force. This is also known as the law of inertia.',
        source_attribution: 'Physics Principles and Problems',
        difficulty_level: 'beginner',
        chunk_index: 0,
      },
    }),
  ]);

  // Create content chunks (without embeddings)
  console.log('🧩 Creating content chunks...');
  const documentChunks = await Promise.all([
    prisma.content_chunks.create({
      data: {
        id: 'chunk1',
        source_type: 'document',
        document_id: documents[0].id,
        content_text: 'Algorithms are step-by-step procedures for solving computational problems. They must be finite, unambiguous, and effective.',
        chunk_order: 0,
        token_count: 25,
      },
    }),
    prisma.content_chunks.create({
      data: {
        id: 'chunk2',
        source_type: 'document',
        document_id: documents[0].id,
        content_text: 'Big O notation describes the asymptotic behavior of algorithms. O(n) represents linear time complexity, while O(log n) represents logarithmic time.',
        chunk_order: 1,
        token_count: 30,
      },
    }),
    prisma.content_chunks.create({
      data: {
        id: 'chunk3',
        source_type: 'document',
        document_id: documents[0].id,
        content_text: 'Sorting algorithms include bubble sort, merge sort, and quicksort. Merge sort has O(n log n) time complexity and is stable.',
        chunk_order: 2,
        token_count: 28,
      },
    }),
    prisma.content_chunks.create({
      data: {
        id: 'chunk4',
        source_type: 'curated_content',
        curated_content_id: curatedContent[0].id,
        content_text: curatedContent[0].content_text,
        chunk_order: 0,
        token_count: 35,
      },
    }),
    prisma.content_chunks.create({
      data: {
        id: 'chunk5',
        source_type: 'curated_content',
        curated_content_id: curatedContent[1].id,
        content_text: curatedContent[1].content_text,
        chunk_order: 0,
        token_count: 40,
      },
    }),
  ]);

  // Create sample exams
  console.log('📝 Creating sample exams...');
  const exams = await Promise.all([
    prisma.exams.create({
      data: {
        user_id: users[0].id,
        title: 'Data Structures Fundamentals',
        content_source: 'document',
        question_count: 5,
        estimated_duration_minutes: 30,
        generation_prompt: 'Generate questions about arrays, time complexity, and basic data structures',
        source_content_ids: [documents[0].id],
        is_active: true,
      },
    }),
    prisma.exams.create({
      data: {
        user_id: users[1].id,
        title: 'Calculus Basics',
        content_source: 'curated_content',
        question_count: 3,
        estimated_duration_minutes: 20,
        generation_prompt: 'Create questions about derivatives and limits',
        source_content_ids: [curatedContent[1].id],
        is_active: true,
      },
    }),
  ]);

  // Create sample questions
  console.log('❓ Creating sample questions...');
  const questions = await Promise.all([
    // Questions for first exam
    prisma.exam_questions.create({
      data: {
        exam_id: exams[0].id,
        question_text: 'What is the time complexity of accessing an element in an array by index?',
        question_type: 'multiple_choice',
        correct_answer: 'O(1)',
        multiple_choice_options: ['O(1)', 'O(n)', 'O(log n)', 'O(n²)'],
        explanation: 'Arrays provide constant-time access to elements by index because they are stored in contiguous memory locations.',
        difficulty_level: 'easy',
        source_chunk_id: documentChunks[0].id,
        points_possible: 2,
        order_index: 0,
      },
    }),
    prisma.exam_questions.create({
      data: {
        exam_id: exams[0].id,
        question_text: 'Which sorting algorithm has O(n log n) time complexity and is stable?',
        question_type: 'multiple_choice',
        correct_answer: 'Merge sort',
        multiple_choice_options: ['Bubble sort', 'Quick sort', 'Merge sort', 'Selection sort'],
        explanation: 'Merge sort divides the array recursively and merges sorted subarrays, maintaining stability.',
        difficulty_level: 'medium',
        source_chunk_id: documentChunks[2].id,
        points_possible: 3,
        order_index: 1,
      },
    }),
    // Questions for second exam
    prisma.exam_questions.create({
      data: {
        exam_id: exams[1].id,
        question_text: 'What does the derivative of a function represent?',
        question_type: 'multiple_choice',
        correct_answer: 'Rate of change at a point',
        multiple_choice_options: ['Area under the curve', 'Rate of change at a point', 'Maximum value', 'Average value'],
        explanation: 'The derivative represents the instantaneous rate of change of the function at any given point.',
        difficulty_level: 'medium',
        source_chunk_id: documentChunks[4].id,
        points_possible: 2,
        order_index: 0,
      },
    }),
  ]);

  // Create sample exam attempts
  console.log('✅ Creating sample exam attempts...');
  const examAttempts = await Promise.all([
    prisma.exam_attempts.create({
      data: {
        user_id: users[0].id,
        exam_id: exams[0].id,
        status: 'completed',
        score_percentage: 85.0,
        points_earned: 4.0,
        points_possible: 5.0,
        time_spent_minutes: 25,
        started_at: new Date('2025-09-02T09:00:00Z'),
        completed_at: new Date('2025-09-02T09:25:00Z'),
      },
    }),
    prisma.exam_attempts.create({
      data: {
        user_id: users[1].id,
        exam_id: exams[1].id,
        status: 'in_progress',
        points_possible: 2.0,
        time_spent_minutes: 10,
        started_at: new Date(),
      },
    }),
  ]);

  // Create sample student answers
  console.log('💬 Creating sample student answers...');
  await Promise.all([
    prisma.student_answers.create({
      data: {
        exam_attempt_id: examAttempts[0].id,
        question_id: questions[0].id,
        user_answer: 'O(1)',
        is_correct: true,
        points_earned: 2.0,
      },
    }),
    prisma.student_answers.create({
      data: {
        exam_attempt_id: examAttempts[0].id,
        question_id: questions[1].id,
        user_answer: 'Quick sort',
        is_correct: false,
        points_earned: 0.0,
      },
    }),
  ]);

  console.log('✨ Database seeding completed successfully!');
  console.log(`Created ${users.length} users`);
  console.log(`Created ${curatedContent.length} curated content items`);
  console.log(`Created ${documents.length} documents`);
  console.log(`Created ${documentChunks.length} content chunks`);
  console.log(`Created ${exams.length} exams`);
  console.log(`Created ${questions.length} questions`);
  console.log(`Created ${examAttempts.length} exam attempts`);
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });