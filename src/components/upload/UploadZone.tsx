"use client"

import React, { useCallback, useState } from 'react'
import { useDropzone, type FileRejection } from 'react-dropzone'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Upload, FileText, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { validateFile, ACCEPTED_FILE_TYPES, type FileValidationError } from '@/lib/file-validation'

interface UploadZoneProps {
  onFilesSelected: (files: File[]) => void
  className?: string
  disabled?: boolean
}

export function UploadZone({ onFilesSelected, className, disabled = false }: UploadZoneProps) {
  const [validationErrors, setValidationErrors] = useState<FileValidationError[]>([])

  const onDrop = useCallback((acceptedFiles: File[], rejectedFiles: FileRejection[]) => {
    const errors: FileValidationError[] = []
    const validFiles: File[] = []

    // Validate accepted files
    acceptedFiles.forEach(file => {
      const validationError = validateFile(file)
      if (validationError) {
        errors.push(validationError)
      } else {
        validFiles.push(file)
      }
    })

    // Handle rejected files
    rejectedFiles.forEach(rejection => {
      errors.push({
        type: 'type',
        message: `${rejection.file.name}: File type not supported`
      })
    })

    setValidationErrors(errors)

    if (validFiles.length > 0) {
      onFilesSelected(validFiles)
    }
  }, [onFilesSelected])

  const { getRootProps, getInputProps, isDragActive, isDragAccept, isDragReject } = useDropzone({
    onDrop,
    accept: ACCEPTED_FILE_TYPES,
    disabled,
    multiple: true
  })

  const dropzoneClassName = cn(
    'border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors',
    {
      'border-blue-400 bg-blue-50': isDragAccept,
      'border-red-400 bg-red-50': isDragReject,
      'border-gray-300 hover:border-gray-400 hover:bg-gray-50': !isDragActive && !disabled,
      'border-gray-200 bg-gray-100 cursor-not-allowed': disabled,
    },
    className
  )

  return (
    <div className="w-full">
      <Card className="w-full">
        <CardContent className="p-0">
          <div {...getRootProps()} className={dropzoneClassName}>
            <input {...getInputProps()} />
            <div className="flex flex-col items-center gap-4">
              <div className="p-4 rounded-full bg-gray-100">
                <Upload className="h-8 w-8 text-gray-600" />
              </div>
              
              {isDragActive ? (
                <div>
                  <p className="text-lg font-medium text-blue-600">
                    {isDragAccept ? 'Drop files here...' : 'File type not supported'}
                  </p>
                  <p className="text-sm text-gray-600">Release to upload</p>
                </div>
              ) : (
                <div>
                  <p className="text-lg font-medium text-gray-700">
                    Drag & drop files here, or click to select
                  </p>
                  <p className="text-sm text-gray-600">
                    Supports PDF, DOCX, and image files (JPG, PNG, GIF)
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    Maximum file size: 10MB
                  </p>
                </div>
              )}
              
              <Button 
                type="button" 
                variant="outline" 
                disabled={disabled}
                className="mt-2"
              >
                <FileText className="h-4 w-4 mr-2" />
                Choose Files
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Display validation errors */}
      {validationErrors.length > 0 && (
        <div className="mt-4 space-y-2">
          {validationErrors.map((error, index) => (
            <div key={index} className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-md">
              <AlertCircle className="h-4 w-4 text-red-500 flex-shrink-0" />
              <span className="text-sm text-red-700">{error.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}