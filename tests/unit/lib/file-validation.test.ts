import { describe, it, expect } from 'vitest'
import { validateFile, getFileTypeCategory, formatFileSize, MAX_FILE_SIZE } from '@/lib/file-validation'

describe('file validation', () => {
  describe('validateFile', () => {
    it('should accept valid PDF files', () => {
      const file = new File(['test'], 'test.pdf', { type: 'application/pdf' })
      const result = validateFile(file)
      expect(result).toBeNull()
    })

    it('should accept valid DOCX files', () => {
      const file = new File(['test'], 'test.docx', { 
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' 
      })
      const result = validateFile(file)
      expect(result).toBeNull()
    })

    it('should accept valid image files', () => {
      const jpegFile = new File(['test'], 'test.jpg', { type: 'image/jpeg' })
      const pngFile = new File(['test'], 'test.png', { type: 'image/png' })
      const gifFile = new File(['test'], 'test.gif', { type: 'image/gif' })
      
      expect(validateFile(jpegFile)).toBeNull()
      expect(validateFile(pngFile)).toBeNull()
      expect(validateFile(gifFile)).toBeNull()
    })

    it('should reject files with unsupported types', () => {
      const file = new File(['test'], 'test.txt', { type: 'text/plain' })
      const result = validateFile(file)
      expect(result).not.toBeNull()
      expect(result?.type).toBe('type')
      expect(result?.message).toContain('File type not supported')
    })

    it('should reject files that are too large', () => {
      // Create a file that exceeds MAX_FILE_SIZE
      const largeFile = new File(['x'.repeat(MAX_FILE_SIZE + 1)], 'large.pdf', { 
        type: 'application/pdf' 
      })
      Object.defineProperty(largeFile, 'size', { value: MAX_FILE_SIZE + 1 })
      
      const result = validateFile(largeFile)
      expect(result).not.toBeNull()
      expect(result?.type).toBe('size')
      expect(result?.message).toContain('File size must be less than')
    })

    it('should accept files at the size limit', () => {
      const maxSizeFile = new File(['x'.repeat(MAX_FILE_SIZE)], 'max.pdf', { 
        type: 'application/pdf' 
      })
      Object.defineProperty(maxSizeFile, 'size', { value: MAX_FILE_SIZE })
      
      const result = validateFile(maxSizeFile)
      expect(result).toBeNull()
    })
  })

  describe('getFileTypeCategory', () => {
    it('should return PDF for PDF files', () => {
      const file = new File(['test'], 'test.pdf', { type: 'application/pdf' })
      expect(getFileTypeCategory(file)).toBe('PDF')
    })

    it('should return DOCX for DOCX files', () => {
      const file = new File(['test'], 'test.docx', { 
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' 
      })
      expect(getFileTypeCategory(file)).toBe('DOCX')
    })

    it('should return IMAGE for image files', () => {
      const jpegFile = new File(['test'], 'test.jpg', { type: 'image/jpeg' })
      const pngFile = new File(['test'], 'test.png', { type: 'image/png' })
      const gifFile = new File(['test'], 'test.gif', { type: 'image/gif' })
      
      expect(getFileTypeCategory(jpegFile)).toBe('IMAGE')
      expect(getFileTypeCategory(pngFile)).toBe('IMAGE')
      expect(getFileTypeCategory(gifFile)).toBe('IMAGE')
    })
  })

  describe('formatFileSize', () => {
    it('should format bytes correctly', () => {
      expect(formatFileSize(0)).toBe('0 Bytes')
      expect(formatFileSize(1)).toBe('1 Bytes')
      expect(formatFileSize(1023)).toBe('1023 Bytes')
    })

    it('should format kilobytes correctly', () => {
      expect(formatFileSize(1024)).toBe('1 KB')
      expect(formatFileSize(2048)).toBe('2 KB')
      expect(formatFileSize(1536)).toBe('1.5 KB')
    })

    it('should format megabytes correctly', () => {
      expect(formatFileSize(1024 * 1024)).toBe('1 MB')
      expect(formatFileSize(2 * 1024 * 1024)).toBe('2 MB')
      expect(formatFileSize(1.5 * 1024 * 1024)).toBe('1.5 MB')
    })

    it('should format gigabytes correctly', () => {
      expect(formatFileSize(1024 * 1024 * 1024)).toBe('1 GB')
      expect(formatFileSize(2.5 * 1024 * 1024 * 1024)).toBe('2.5 GB')
    })
  })
})