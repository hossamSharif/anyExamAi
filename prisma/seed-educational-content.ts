// Prisma seed file for educational content
import { PrismaClient } from '@prisma/client'
import { EducationalContentSeeder } from '../scripts/seed-educational-content.js'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding educational content via Prisma...')
  
  const seeder = new EducationalContentSeeder()
  
  // Smaller batch for Prisma seed (to avoid timeouts)
  const config = {
    targetChunkCount: 100,         // Smaller target for initial seed
    maxChunksPerSubject: 25,       // Fewer chunks per subject
    batchSize: 10,                 // Smaller batches
    enableEmbeddings: true,        // Generate embeddings
    verifyBeforeSeeding: true,     // Verify setup
    clearExistingContent: false    // Don't clear existing data
  }
  
  try {
    const result = await seeder.seedEducationalContent(config)
    
    if (result.success) {
      console.log(`✅ Seeded ${result.summary.successfullyStored} educational content chunks`)
      console.log(`💰 Total cost: $${result.summary.totalCost.toFixed(4)}`)
    } else {
      console.error('❌ Seeding failed:', result.errors)
      throw new Error('Educational content seeding failed')
    }
    
  } catch (error) {
    console.error('💥 Error during seeding:', error)
    throw error
  }
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })