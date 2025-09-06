"use client"

import React from 'react'
import { UploadZone } from './UploadZone'
import { UploadProgressList } from './UploadProgress'
import { useUpload } from './useUpload'
import { useUploadStore } from '@/stores/upload-store'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface UploadInterfaceProps {
  onUploadComplete?: (documentId: string, fileName: string) => void
  className?: string
}

export function UploadInterface({ onUploadComplete, className }: UploadInterfaceProps) {
  const { uploads } = useUploadStore()
  const { uploadFiles, cancelUpload, isUploading } = useUpload()

  const handleFilesSelected = async (files: File[]) => {
    try {
      await uploadFiles(files)
      
      // Notify parent component of completed uploads
      if (onUploadComplete) {
        Object.values(uploads).forEach(upload => {
          if (upload.status === 'completed' && upload.documentId) {
            onUploadComplete(upload.documentId, upload.fileName)
          }
        })
      }
    } catch (error) {
      console.error('Upload failed:', error)
    }
  }

  const handleRetry = async (fileId: string) => {
    const upload = uploads[fileId]
    if (upload) {
      // Note: In a real implementation, we'd need to store the original File object
      // For now, we'll just remove the failed upload
      cancelUpload(fileId)
    }
  }

  const completedUploads = Object.values(uploads).filter(upload => upload.status === 'completed')
  const hasActiveUploads = Object.values(uploads).some(upload => upload.status === 'uploading' || upload.status === 'error')

  return (
    <div className={className}>
      <Card>
        <CardHeader>
          <CardTitle>Upload Documents</CardTitle>
          <CardDescription>
            Upload PDF, DOCX, or image files to start generating your exam questions.
            Maximum file size is 10MB per file.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Upload Zone */}
          <UploadZone 
            onFilesSelected={handleFilesSelected}
            disabled={isUploading}
          />
          
          {/* Upload Progress */}
          {hasActiveUploads && (
            <div>
              <h3 className="text-sm font-medium text-gray-900 mb-3">Upload Progress</h3>
              <UploadProgressList
                uploads={uploads}
                onCancel={cancelUpload}
                onRetry={handleRetry}
              />
            </div>
          )}
          
          {/* Completed Uploads */}
          {completedUploads.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-gray-900 mb-3">
                Successfully Uploaded ({completedUploads.length})
              </h3>
              <div className="space-y-2">
                {completedUploads.map(upload => (
                  <div key={upload.fileId} className="p-3 bg-green-50 border border-green-200 rounded-md">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-green-900">{upload.fileName}</p>
                        <p className="text-xs text-green-700">
                          Document ID: {upload.documentId}
                        </p>
                      </div>
                      <div className="text-xs text-green-600">
                        Ready for processing
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {/* Next Steps Guidance */}
          {completedUploads.length > 0 && (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-md">
              <h4 className="text-sm font-medium text-blue-900 mb-2">Next Steps</h4>
              <p className="text-sm text-blue-700">
                Your documents have been uploaded successfully and are being processed. 
                You can now proceed to configure your exam settings and generate questions.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}