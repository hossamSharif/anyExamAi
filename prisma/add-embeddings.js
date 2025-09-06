require('dotenv').config({ path: '.env.local' });
const { Client } = require('pg');

// Generate sample embeddings (in production, these would be from OpenAI)
function generateSampleEmbedding() {
  return new Array(1536).fill(0).map(() => Math.random() * 2 - 1);
}

async function main() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('🌱 Starting embeddings seeding...');
    
    // Add embeddings to curated_content
    console.log('📚 Adding embeddings to curated_content...');
    
    // Get all curated content records
    const curatedContentResult = await client.query('SELECT id FROM curated_content');
    const curatedContentIds = curatedContentResult.rows.map(row => row.id);
    
    for (const id of curatedContentIds) {
      const embedding = generateSampleEmbedding();
      await client.query(`
        UPDATE curated_content 
        SET embedding = $1::vector 
        WHERE id = $2
      `, [`[${embedding.join(',')}]`, id]);
      console.log(`✓ Added embedding to curated content: ${id}`);
    }
    
    // Add embeddings to content_chunks
    console.log('🧩 Adding embeddings to content_chunks...');
    
    // Get all content chunk records
    const contentChunksResult = await client.query('SELECT id FROM content_chunks');
    const contentChunkIds = contentChunksResult.rows.map(row => row.id);
    
    for (const id of contentChunkIds) {
      const embedding = generateSampleEmbedding();
      await client.query(`
        UPDATE content_chunks 
        SET embedding = $1::vector 
        WHERE id = $2
      `, [`[${embedding.join(',')}]`, id]);
      console.log(`✓ Added embedding to content chunk: ${id}`);
    }

    console.log('✨ Embeddings seeding completed successfully!');
    console.log(`Updated ${curatedContentIds.length} curated content records`);
    console.log(`Updated ${contentChunkIds.length} content chunk records`);
    
  } catch (error) {
    console.error('❌ Error during embeddings seeding:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();