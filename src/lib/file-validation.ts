// File validation utilities

export const ACCEPTED_FILE_TYPES = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/gif': ['.gif']
} as const

export const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB in bytes

export interface FileValidationError {
  type: 'size' | 'type'
  message: string
}

export function validateFile(file: File): FileValidationError | null {
  // Check file size
  if (file.size > MAX_FILE_SIZE) {
    return {
      type: 'size',
      message: `File size must be less than ${MAX_FILE_SIZE / 1024 / 1024}MB. Your file is ${(file.size / 1024 / 1024).toFixed(2)}MB.`
    }
  }
  
  // Check file type
  if (!Object.keys(ACCEPTED_FILE_TYPES).includes(file.type)) {
    return {
      type: 'type',
      message: `File type not supported. Please upload PDF, DOCX, or image files (JPG, PNG, GIF).`
    }
  }
  
  return null
}

export function getFileTypeCategory(file: File): 'PDF' | 'DOCX' | 'IMAGE' {
  if (file.type === 'application/pdf') return 'PDF'
  if (file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'DOCX'
  return 'IMAGE'
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}