import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { UploadProgress, UploadProgressList } from '@/components/upload/UploadProgress'
import type { UploadProgress as UploadProgressType } from '@/stores/upload-store'

describe('UploadProgress', () => {
  const mockOnCancel = vi.fn()
  const mockOnRetry = vi.fn()

  const createMockUpload = (overrides: Partial<UploadProgressType> = {}): UploadProgressType => ({
    fileId: 'test-file-id',
    fileName: 'test-document.pdf',
    progress: 50,
    status: 'uploading',
    ...overrides,
  })

  beforeEach(() => {
    mockOnCancel.mockClear()
    mockOnRetry.mockClear()
  })

  it('should render uploading file with progress', () => {
    const upload = createMockUpload({ progress: 75, status: 'uploading' })
    render(<UploadProgress upload={upload} />)
    
    expect(screen.getByText('test-document.pdf')).toBeInTheDocument()
    expect(screen.getByText('Uploading... 75%')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })

  it('should render completed upload', () => {
    const upload = createMockUpload({ 
      progress: 100, 
      status: 'completed',
      documentId: 'doc-123' 
    })
    render(<UploadProgress upload={upload} />)
    
    expect(screen.getByText('test-document.pdf')).toBeInTheDocument()
    expect(screen.getByText('Upload complete')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('should render error state with retry button', () => {
    const upload = createMockUpload({ 
      status: 'error',
      error: 'Upload failed due to network error' 
    })
    render(<UploadProgress upload={upload} onRetry={mockOnRetry} />)
    
    expect(screen.getByText('test-document.pdf')).toBeInTheDocument()
    expect(screen.getAllByText('Upload failed due to network error')).toHaveLength(2) // Status text and error box
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('should call onCancel when cancel button is clicked', () => {
    const upload = createMockUpload()
    render(<UploadProgress upload={upload} onCancel={mockOnCancel} />)
    
    const cancelButton = screen.getByRole('button')
    fireEvent.click(cancelButton)
    
    expect(mockOnCancel).toHaveBeenCalledWith('test-file-id')
  })

  it('should call onRetry when retry button is clicked', () => {
    const upload = createMockUpload({ 
      status: 'error',
      error: 'Upload failed' 
    })
    render(<UploadProgress upload={upload} onRetry={mockOnRetry} />)
    
    const retryButton = screen.getByRole('button', { name: 'Retry' })
    fireEvent.click(retryButton)
    
    expect(mockOnRetry).toHaveBeenCalledWith('test-file-id')
  })

  it('should not show cancel/retry buttons when callbacks are not provided', () => {
    const upload = createMockUpload({ status: 'error', error: 'Failed' })
    render(<UploadProgress upload={upload} />)
    
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('UploadProgressList', () => {
  const mockOnCancel = vi.fn()
  const mockOnRetry = vi.fn()

  it('should render nothing when uploads are empty', () => {
    const { container } = render(<UploadProgressList uploads={{}} />)
    expect(container.firstChild).toBeNull()
  })

  it('should render multiple uploads', () => {
    const uploads = {
      'file1': {
        fileId: 'file1',
        fileName: 'document1.pdf',
        progress: 25,
        status: 'uploading' as const,
      },
      'file2': {
        fileId: 'file2',
        fileName: 'document2.docx',
        progress: 100,
        status: 'completed' as const,
        documentId: 'doc-2',
      },
      'file3': {
        fileId: 'file3',
        fileName: 'document3.jpg',
        progress: 0,
        status: 'error' as const,
        error: 'Failed to upload',
      }
    }

    render(
      <UploadProgressList 
        uploads={uploads} 
        onCancel={mockOnCancel}
        onRetry={mockOnRetry}
      />
    )
    
    expect(screen.getByText('document1.pdf')).toBeInTheDocument()
    expect(screen.getByText('document2.docx')).toBeInTheDocument()
    expect(screen.getByText('document3.jpg')).toBeInTheDocument()
    
    expect(screen.getByText('Uploading... 25%')).toBeInTheDocument()
    expect(screen.getByText('Upload complete')).toBeInTheDocument()
    expect(screen.getAllByText('Failed to upload')).toHaveLength(2) // Status text and error box
  })

  it('should pass callbacks to individual upload components', () => {
    const uploads = {
      'file1': {
        fileId: 'file1',
        fileName: 'document1.pdf',
        progress: 0,
        status: 'error' as const,
        error: 'Failed',
      }
    }

    render(
      <UploadProgressList 
        uploads={uploads} 
        onCancel={mockOnCancel}
        onRetry={mockOnRetry}
      />
    )
    
    const retryButton = screen.getByRole('button', { name: 'Retry' })
    fireEvent.click(retryButton)
    expect(mockOnRetry).toHaveBeenCalledWith('file1')
  })
})