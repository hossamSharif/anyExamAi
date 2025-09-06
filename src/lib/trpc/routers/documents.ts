import { z } from 'zod'
import { router, protectedProcedure } from '../init'
import { TRPCError } from '@trpc/server'
import { createClient } from '@supabase/supabase-js'
import { config } from '@/lib/config'
import { prisma } from '@/lib/prisma'
import { getFileTypeCategory } from '@/lib/file-validation'

// Supabase client for server-side operations with service key
const supabaseAdmin = createClient(
  config.supabase.url,
  config.supabase.serviceRoleKey
)

export const documentsRouter = router({
  uploadDocument: protectedProcedure
    .input(z.object({
      fileName: z.string(),
      fileType: z.string(),
      fileSize: z.number(),
      file: z.instanceof(Buffer).optional(), // For future direct buffer upload
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { fileName, fileType, fileSize } = input
        const { userId } = ctx
        
        // Create file path with user ID and timestamp
        const timestamp = Date.now()
        const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_')
        const storagePath = `documents/${userId}/${timestamp}-${sanitizedFileName}`
        
        // Generate signed upload URL for client-side upload
        const { data: signedUrlData, error: signedUrlError } = await supabaseAdmin
          .storage
          .from('documents')
          .createSignedUploadUrl(storagePath)
        
        if (signedUrlError) {
          throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Failed to create upload URL',
            cause: signedUrlError,
          })
        }
        
        // Create document record in database
        const document = await prisma.documents.create({
          data: {
            user_id: userId,
            filename: fileName,
            file_type: getFileTypeCategory({ type: fileType } as File),
            storage_path: storagePath,
            file_size_mb: fileSize / (1024 * 1024),
            processing_status: 'PENDING',
            content_chunks: 0,
          }
        })
        
        return {
          documentId: document.id,
          uploadUrl: signedUrlData.signedUrl,
          token: signedUrlData.token,
          path: storagePath,
        }
      } catch (error) {
        console.error('Upload document error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to initiate document upload',
          cause: error,
        })
      }
    }),
    
  confirmUpload: protectedProcedure
    .input(z.object({
      documentId: z.string(),
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { documentId } = input
        const { userId } = ctx
        
        // Verify document exists and belongs to user
        const document = await prisma.documents.findFirst({
          where: {
            id: documentId,
            user_id: userId,
          }
        })
        
        if (!document) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Document not found',
          })
        }
        
        // Verify file exists in storage
        const { data: fileData, error: fileError } = await supabaseAdmin
          .storage
          .from('documents')
          .list(document.storage_path.split('/').slice(0, -1).join('/'), {
            search: document.storage_path.split('/').pop()
          })
        
        if (fileError || !fileData || fileData.length === 0) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'File not found in storage',
          })
        }
        
        // Update document status and metadata
        const updatedDocument = await prisma.documents.update({
          where: { id: documentId },
          data: {
            processing_status: 'PROCESSING',
            processing_started_at: new Date(),
          }
        })
        
        return {
          document: updatedDocument,
          message: 'Upload confirmed successfully'
        }
      } catch (error) {
        console.error('Confirm upload error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to confirm upload',
          cause: error,
        })
      }
    }),
    
  getProcessingStatus: protectedProcedure
    .input(z.object({
      documentId: z.string(),
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { documentId } = input
        const { userId } = ctx
        
        const document = await prisma.documents.findFirst({
          where: {
            id: documentId,
            user_id: userId,
          }
        })
        
        if (!document) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Document not found',
          })
        }
        
        return {
          id: document.id,
          filename: document.filename,
          fileType: document.file_type,
          processingStatus: document.processing_status,
          fileSizeMb: document.file_size_mb,
          contentChunks: document.content_chunks,
          processingStartedAt: document.processing_started_at,
          processingCompletedAt: document.processing_completed_at,
          errorMessage: document.error_message,
        }
      } catch (error) {
        console.error('Get processing status error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get processing status',
          cause: error,
        })
      }
    }),
})