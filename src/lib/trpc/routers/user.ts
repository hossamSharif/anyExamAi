import { z } from 'zod'
import { router, publicProcedure, protectedProcedure } from '../init'
import { prisma } from '@/lib/prisma'
import { TRPCError } from '@trpc/server'

export const userRouter = router({
  // Create user profile (called during registration)
  createProfile: publicProcedure
    .input(
      z.object({
        authId: z.string(),
        email: z.string().email(),
        fullName: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        const existingUser = await prisma.users.findUnique({
          where: { auth_id: input.authId }
        })

        if (existingUser) {
          return existingUser
        }

        const user = await prisma.users.create({
          data: {
            auth_id: input.authId,
            email: input.email,
            name: input.fullName || null,
            subscription_tier: 'free',
            last_active: new Date(),
          },
        })

        return user
      } catch (error) {
        console.error('Error creating user profile:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to create user profile',
        })
      }
    }),

  // Get current user profile
  getProfile: protectedProcedure
    .query(async ({ ctx }) => {
      const user = await prisma.users.findUnique({
        where: { id: ctx.userId }
      })

      if (!user) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'User profile not found',
        })
      }

      return user
    }),

  // Update user profile
  updateProfile: protectedProcedure
    .input(
      z.object({
        fullName: z.string().optional(),
        subscriptionTier: z.enum(['free', 'premium']).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const user = await prisma.users.update({
          where: { id: ctx.userId },
          data: {
            name: input.fullName,
            subscription_tier: input.subscriptionTier,
            last_active: new Date(),
          },
        })

        return user
      } catch (error) {
        console.error('Error updating user profile:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to update user profile',
        })
      }
    }),

  // Update last active timestamp
  updateLastActive: protectedProcedure
    .mutation(async ({ ctx }) => {
      try {
        await prisma.users.update({
          where: { id: ctx.userId },
          data: {
            last_active: new Date(),
          },
        })
        
        return { success: true }
      } catch (error) {
        console.error('Error updating last active:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to update last active timestamp',
        })
      }
    }),

  // Delete user profile (for account deletion)
  deleteProfile: protectedProcedure
    .mutation(async ({ ctx }) => {
      try {
        await prisma.users.delete({
          where: { id: ctx.userId }
        })
        
        return { success: true }
      } catch (error) {
        console.error('Error deleting user profile:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to delete user profile',
        })
      }
    }),
})