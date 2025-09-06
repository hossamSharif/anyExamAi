import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { UploadZone } from '@/components/upload/UploadZone'

// Mock react-dropzone
vi.mock('react-dropzone', () => ({
  useDropzone: vi.fn(() => ({
    getRootProps: () => ({ 'data-testid': 'dropzone' }),
    getInputProps: () => ({ 'data-testid': 'file-input' }),
    isDragActive: false,
    isDragAccept: false,
    isDragReject: false,
  })),
}))

describe('UploadZone', () => {
  const mockOnFilesSelected = vi.fn()

  beforeEach(() => {
    mockOnFilesSelected.mockClear()
  })

  it('should render upload zone with proper content', () => {
    render(<UploadZone onFilesSelected={mockOnFilesSelected} />)
    
    expect(screen.getByText('Drag & drop files here, or click to select')).toBeInTheDocument()
    expect(screen.getByText('Supports PDF, DOCX, and image files (JPG, PNG, GIF)')).toBeInTheDocument()
    expect(screen.getByText('Maximum file size: 10MB')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /choose files/i })).toBeInTheDocument()
  })

  it('should be disabled when disabled prop is true', () => {
    render(<UploadZone onFilesSelected={mockOnFilesSelected} disabled={true} />)
    
    const button = screen.getByRole('button', { name: /choose files/i })
    expect(button).toBeDisabled()
  })

  it('should apply custom className', () => {
    const { container } = render(
      <UploadZone onFilesSelected={mockOnFilesSelected} className="custom-class" />
    )
    
    expect(container.querySelector('.custom-class')).toBeInTheDocument()
  })

  // Note: Additional drag state tests would require more complex mocking
  // The basic functionality tests above cover the core component behavior
})