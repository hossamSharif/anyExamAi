#!/usr/bin/env tsx
// Simple runner script for database seeding
import { EducationalContentSeeder } from './seed-educational-content.js'

async function runSeeding() {
  console.log('🌱 Starting Educational Content Database Seeding')
  console.log('===============================================\n')
  
  const seeder = new EducationalContentSeeder()
  
  // Configuration for actual seeding
  const config = {
    targetChunkCount: 1000,        // Target number of chunks
    maxChunksPerSubject: 250,      // Max chunks per subject
    batchSize: 50,                 // Batch size for processing
    enableEmbeddings: true,        // Generate real embeddings
    verifyBeforeSeeding: true,     // Verify setup first
    clearExistingContent: false    // Set to true to clear existing data
  }
  
  // Progress callback
  const onProgress = (progress: any) => {
    const percent = Math.round((progress.processedChunks / progress.totalChunks) * 100)
    const costSoFar = `$${(progress.tokensUsed * 0.00002 / 1000).toFixed(4)}`
    console.log(`📈 Progress: ${percent}% | Chunks: ${progress.processedChunks}/${progress.totalChunks} | Cost: ${costSoFar}`)
    console.log(`   Current: ${progress.currentSubject}`)
    if (progress.estimatedRemainingMs > 0) {
      console.log(`   ETA: ${Math.round(progress.estimatedRemainingMs / 1000)}s remaining`)
    }
    console.log()
  }
  
  try {
    // Run the seeding process
    const result = await seeder.seedEducationalContent(config, onProgress)
    
    if (result.success) {
      console.log('\n🎉 Seeding completed successfully!')
      console.log('\n📊 Final Results:')
      console.log(`   • Total chunks processed: ${result.summary.totalChunks}`)
      console.log(`   • Successfully stored: ${result.summary.successfullyStored}`)
      console.log(`   • Failed chunks: ${result.summary.failedChunks}`)
      console.log(`   • Subjects covered: ${result.summary.totalSubjects}`)
      console.log(`   • Total embeddings: ${result.summary.totalEmbeddings}`)
      console.log(`   • Total cost: $${result.summary.totalCost.toFixed(4)}`)
      console.log(`   • Processing time: ${(result.summary.processingTimeMs / 1000).toFixed(1)}s`)
      
      // Verify the results
      console.log('\n🔍 Verifying seeded content...')
      const qualityCheck = await seeder.verifyContentQuality()
      if (qualityCheck.success) {
        console.log(`   • Diversity score: ${(qualityCheck.diversityScore * 100).toFixed(1)}%`)
        console.log(`   • Quality score: ${(qualityCheck.qualityScore * 100).toFixed(1)}%`)
        console.log(`   • Total records in DB: ${qualityCheck.details.totalRecords}`)
      }
      
    } else {
      console.error('\n❌ Seeding failed!')
      if (result.errors.length > 0) {
        console.error('Errors:')
        result.errors.forEach(error => console.error(`   • ${error}`))
      }
    }
    
  } catch (error) {
    console.error('\n💥 Fatal error during seeding:', error)
    process.exit(1)
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runSeeding()
    .then(() => {
      console.log('\n✅ Seeding process completed')
      process.exit(0)
    })
    .catch((error) => {
      console.error('\n💥 Seeding process failed:', error)
      process.exit(1)
    })
}

export { runSeeding }