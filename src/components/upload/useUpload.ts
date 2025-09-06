import { useCallback } from 'react'
import { useUploadStore } from '@/stores/upload-store'
import { trpc } from '@/lib/trpc/client'
import { validateFile } from '@/lib/file-validation'

export function useUpload() {
  const { addUpload, updateProgress, completeUpload, setError, removeUpload } = useUploadStore()
  const uploadDocumentMutation = trpc.documents.uploadDocument.useMutation()
  const confirmUploadMutation = trpc.documents.confirmUpload.useMutation()
  
  const uploadSingleFile = useCallback(async (file: File): Promise<void> => {
    const fileId = addUpload(file)
    
    try {
      // Step 1: Get signed upload URL from tRPC
      updateProgress(fileId, 5)
      const uploadData = await uploadDocumentMutation.mutateAsync({
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
      })
      
      // Step 2: Upload file directly to Supabase Storage
      updateProgress(fileId, 10)
      
      const formData = new FormData()
      formData.append('file', file)
      if (uploadData.token) {
        formData.append('token', uploadData.token)
      }
      
      const uploadResponse = await fetch(uploadData.uploadUrl, {
        method: 'POST',
        body: formData,
      })
      
      if (!uploadResponse.ok) {
        throw new Error(`Upload failed: ${uploadResponse.statusText}`)
      }
      
      // Step 3: Confirm upload completion
      updateProgress(fileId, 95)
      await confirmUploadMutation.mutateAsync({
        documentId: uploadData.documentId,
      })
      
      // Complete the upload
      updateProgress(fileId, 100)
      completeUpload(fileId, uploadData.documentId)
    } catch (error) {
      console.error('Upload error:', error)
      setError(fileId, error instanceof Error ? error.message : 'Upload failed')
    }
  }, [
    addUpload,
    updateProgress,
    completeUpload,
    setError,
    uploadDocumentMutation,
    confirmUploadMutation,
  ])

  const uploadFiles = useCallback(async (files: File[]) => {
    const uploads: Promise<void>[] = []
    
    files.forEach(file => {
      // Validate file before starting upload
      const validationError = validateFile(file)
      if (validationError) {
        const fileId = addUpload(file)
        setError(fileId, validationError.message)
        return
      }
      
      uploads.push(uploadSingleFile(file))
    })
    
    await Promise.all(uploads)
  }, [addUpload, setError, uploadSingleFile])
  
  const cancelUpload = useCallback((fileId: string) => {
    // Note: In a production app, you'd want to cancel the actual upload request
    removeUpload(fileId)
  }, [removeUpload])
  
  const retryUpload = useCallback(async (fileId: string, file: File) => {
    removeUpload(fileId)
    await uploadSingleFile(file)
  }, [removeUpload, uploadSingleFile])
  
  return {
    uploadFiles,
    cancelUpload,
    retryUpload,
    isUploading: uploadDocumentMutation.isPending || confirmUploadMutation.isPending,
  }
}