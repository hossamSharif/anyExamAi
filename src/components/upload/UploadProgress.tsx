"use client"

import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { X, CheckCircle, XCircle, FileText } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { UploadProgress as UploadProgressType } from '@/stores/upload-store'

interface UploadProgressProps {
  upload: UploadProgressType
  onCancel?: (fileId: string) => void
  onRetry?: (fileId: string) => void
  className?: string
}

export function UploadProgress({ upload, onCancel, onRetry, className }: UploadProgressProps) {
  const { fileId, fileName, progress, status, error } = upload

  const getStatusIcon = () => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="h-5 w-5 text-green-600" />
      case 'error':
        return <XCircle className="h-5 w-5 text-red-600" />
      default:
        return <FileText className="h-5 w-5 text-blue-600" />
    }
  }

  const getStatusText = () => {
    switch (status) {
      case 'completed':
        return 'Upload complete'
      case 'error':
        return error || 'Upload failed'
      default:
        return `Uploading... ${progress}%`
    }
  }

  return (
    <Card className={cn('w-full', className)}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 flex-1">
            {getStatusIcon()}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">
                {fileName}
              </p>
              <p className={cn(
                'text-xs',
                status === 'completed' ? 'text-green-600' : 
                status === 'error' ? 'text-red-600' : 
                'text-gray-600'
              )}>
                {getStatusText()}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {status === 'error' && onRetry && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onRetry(fileId)}
              >
                Retry
              </Button>
            )}
            {(status === 'uploading' || status === 'error') && onCancel && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onCancel(fileId)}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
        
        {/* Progress bar for uploading files */}
        {status === 'uploading' && (
          <div className="mt-3">
            <Progress value={progress} className="w-full" />
          </div>
        )}
        
        {/* Error message */}
        {status === 'error' && error && (
          <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">
            {error}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

interface UploadProgressListProps {
  uploads: Record<string, UploadProgressType>
  onCancel?: (fileId: string) => void
  onRetry?: (fileId: string) => void
  className?: string
}

export function UploadProgressList({ uploads, onCancel, onRetry, className }: UploadProgressListProps) {
  const uploadList = Object.values(uploads)
  
  if (uploadList.length === 0) {
    return null
  }

  return (
    <div className={cn('space-y-3', className)}>
      {uploadList.map(upload => (
        <UploadProgress
          key={upload.fileId}
          upload={upload}
          onCancel={onCancel}
          onRetry={onRetry}
        />
      ))}
    </div>
  )
}