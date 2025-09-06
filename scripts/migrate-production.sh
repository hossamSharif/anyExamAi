#!/bin/bash

# Production database migration script
# This script should be run during deployment to ensure database schema is up to date

set -e # Exit on any error

echo "🔄 Starting production database migration..."

# Check if DATABASE_URL is set
if [ -z "$DATABASE_URL" ]; then
    echo "❌ Error: DATABASE_URL environment variable is not set"
    exit 1
fi

echo "📊 Database URL configured: ${DATABASE_URL%%@*}@***"

# Generate Prisma client (in case it's needed)
echo "🔧 Generating Prisma client..."
npx prisma generate

# Run database migrations
echo "📦 Applying database migrations..."
npx prisma migrate deploy

# Verify migration success
echo "✅ Checking migration status..."
npx prisma migrate status

# Optional: Seed production database with initial data if needed
# Uncomment the following lines if you have production seeds
# echo "🌱 Seeding production database..."
# npm run db:seed

echo "✅ Production database migration completed successfully!"

# Health check - verify database connectivity
echo "🏥 Running database health check..."
if npx prisma db execute --stdin <<< "SELECT 1 as health_check;" > /dev/null 2>&1; then
    echo "✅ Database connectivity verified"
else
    echo "❌ Database connectivity check failed"
    exit 1
fi

echo "🚀 Database is ready for production!"