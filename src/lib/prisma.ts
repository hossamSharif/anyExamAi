import { PrismaClient } from '@prisma/client';

// Configuration object following coding standards
const config = {
  nodeEnv: process.env.NODE_ENV,
};

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (config.nodeEnv !== 'production') globalForPrisma.prisma = prisma;