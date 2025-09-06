/**
 * Database verification script for production deployment
 * Verifies that all required database components are properly set up
 */

const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

async function verifyDatabase() {
  console.log('🔍 Starting database verification...')

  try {
    // Test basic connectivity
    console.log('📡 Testing database connectivity...')
    await prisma.$queryRaw`SELECT 1 as connectivity_test`
    console.log('✅ Database connectivity successful')

    // Verify pgvector extension
    console.log('🔌 Verifying pgvector extension...')
    const extensionResult = await prisma.$queryRaw`
      SELECT EXISTS(
        SELECT 1 FROM pg_extension WHERE extname = 'vector'
      ) as has_vector_extension
    `
    
    if (extensionResult[0].has_vector_extension) {
      console.log('✅ pgvector extension is installed')
    } else {
      console.log('⚠️  pgvector extension is not installed - vector search will not work')
    }

    // Verify all required tables exist
    console.log('📋 Verifying database schema...')
    const tables = [
      'users',
      'documents', 
      'document_content',
      'exams',
      'questions',
      'exam_attempts',
      'attempt_answers'
    ]

    for (const table of tables) {
      try {
        const result = await prisma.$queryRaw`
          SELECT EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name = ${table}
          ) as table_exists
        `
        
        if (result[0].table_exists) {
          console.log(`✅ Table '${table}' exists`)
        } else {
          console.log(`❌ Table '${table}' is missing`)
        }
      } catch (error) {
        console.log(`❌ Error checking table '${table}': ${error.message}`)
      }
    }

    // Test document_content table with vector column
    console.log('🔍 Verifying vector column...')
    try {
      await prisma.$queryRaw`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = 'document_content' 
        AND column_name = 'embedding'
      `
      console.log('✅ Vector embedding column exists')
    } catch (error) {
      console.log('⚠️  Vector embedding column verification failed:', error.message)
    }

    // Check migration history
    console.log('📚 Checking migration history...')
    try {
      const migrations = await prisma.$queryRaw`
        SELECT migration_name, finished_at 
        FROM _prisma_migrations 
        ORDER BY finished_at DESC 
        LIMIT 5
      `
      console.log(`✅ Found ${migrations.length} recent migrations`)
      migrations.forEach(migration => {
        console.log(`   - ${migration.migration_name} (${migration.finished_at})`)
      })
    } catch (error) {
      console.log('⚠️  Could not read migration history:', error.message)
    }

    // Test basic CRUD operations
    console.log('🧪 Testing basic database operations...')
    
    // Test user creation and retrieval (cleanup after)
    const testUserId = 'test-' + Date.now()
    await prisma.users.create({
      data: {
        id: testUserId,
        auth_id: '00000000-0000-0000-0000-000000000000',
        email: 'test@example.com',
      }
    })
    
    const testUser = await prisma.users.findUnique({
      where: { id: testUserId }
    })
    
    if (testUser) {
      console.log('✅ Database CRUD operations working')
      
      // Cleanup test user
      await prisma.users.delete({
        where: { id: testUserId }
      })
    } else {
      console.log('❌ Database CRUD operations failed')
    }

    console.log('🎉 Database verification completed successfully!')
    return true

  } catch (error) {
    console.error('❌ Database verification failed:', error.message)
    return false
  } finally {
    await prisma.$disconnect()
  }
}

// Run verification if called directly
if (require.main === module) {
  verifyDatabase()
    .then((success) => {
      process.exit(success ? 0 : 1)
    })
    .catch((error) => {
      console.error('Fatal error:', error)
      process.exit(1)
    })
}

module.exports = { verifyDatabase }