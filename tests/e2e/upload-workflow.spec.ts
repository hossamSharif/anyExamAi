import { test, expect } from '@playwright/test'
import path from 'path'

// Mock files for testing
const TEST_FILES = {
  pdf: path.join(__dirname, 'fixtures', 'test-document.pdf'),
  docx: path.join(__dirname, 'fixtures', 'test-document.docx'),
  image: path.join(__dirname, 'fixtures', 'test-image.jpg'),
  unsupported: path.join(__dirname, 'fixtures', 'test-document.txt'),
  large: path.join(__dirname, 'fixtures', 'large-file.pdf'),
}

test.describe('Upload Workflow', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to upload page (assuming user is already authenticated)
    await page.goto('/documents/upload')
  })

  test('should display upload interface', async ({ page }) => {
    await expect(page.getByText('Upload Documents')).toBeVisible()
    await expect(page.getByText('Drag & drop files here, or click to select')).toBeVisible()
    await expect(page.getByText('Supports PDF, DOCX, and image files')).toBeVisible()
    await expect(page.getByText('Maximum file size: 10MB')).toBeVisible()
    await expect(page.getByRole('button', { name: /choose files/i })).toBeVisible()
  })

  test('should upload PDF file successfully', async ({ page }) => {
    // Setup file chooser
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    // Upload PDF file
    await fileChooser.setFiles(TEST_FILES.pdf)

    // Wait for upload to complete
    await expect(page.getByText('Upload complete')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText('test-document.pdf')).toBeVisible()
    
    // Check success message
    await expect(page.getByText('Successfully Uploaded (1)')).toBeVisible()
    await expect(page.getByText('Ready for processing')).toBeVisible()
  })

  test('should upload DOCX file successfully', async ({ page }) => {
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    await fileChooser.setFiles(TEST_FILES.docx)

    await expect(page.getByText('Upload complete')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText('test-document.docx')).toBeVisible()
  })

  test('should upload image file successfully', async ({ page }) => {
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    await fileChooser.setFiles(TEST_FILES.image)

    await expect(page.getByText('Upload complete')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText('test-image.jpg')).toBeVisible()
  })

  test('should upload multiple files at once', async ({ page }) => {
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    // Upload multiple files
    await fileChooser.setFiles([TEST_FILES.pdf, TEST_FILES.docx, TEST_FILES.image])

    // Wait for all uploads to complete
    await expect(page.getByText('Successfully Uploaded (3)')).toBeVisible({ timeout: 15000 })
    
    // Verify all files are listed
    await expect(page.getByText('test-document.pdf')).toBeVisible()
    await expect(page.getByText('test-document.docx')).toBeVisible()
    await expect(page.getByText('test-image.jpg')).toBeVisible()
  })

  test('should show progress during upload', async ({ page }) => {
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    await fileChooser.setFiles(TEST_FILES.pdf)

    // Check progress indicators appear
    await expect(page.getByText('Upload Progress')).toBeVisible()
    await expect(page.getByText(/Uploading\.\.\./)).toBeVisible()
    
    // Progress bar should be visible
    await expect(page.locator('[role="progressbar"]')).toBeVisible()
    
    // Eventually completes
    await expect(page.getByText('Upload complete')).toBeVisible({ timeout: 10000 })
  })

  test('should reject unsupported file types', async ({ page }) => {
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    await fileChooser.setFiles(TEST_FILES.unsupported)

    // Should show validation error
    await expect(page.getByText(/File type not supported/)).toBeVisible()
    await expect(page.getByText(/Please upload PDF, DOCX, or image files/)).toBeVisible()
  })

  test('should reject files that are too large', async ({ page }) => {
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    await fileChooser.setFiles(TEST_FILES.large)

    // Should show size validation error
    await expect(page.getByText(/File size must be less than/)).toBeVisible()
  })

  test('should handle upload failures gracefully', async ({ page }) => {
    // Mock network failure
    await page.route('/api/trpc/**', route => route.abort())

    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    await fileChooser.setFiles(TEST_FILES.pdf)

    // Should show error state
    await expect(page.getByText(/Upload failed/)).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  })

  test('should allow canceling uploads', async ({ page }) => {
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    await fileChooser.setFiles(TEST_FILES.pdf)

    // Wait for upload to start
    await expect(page.getByText('Upload Progress')).toBeVisible()
    
    // Cancel the upload
    const cancelButton = page.locator('button[aria-label="Cancel upload"]').or(page.getByRole('button').filter({ hasText: '✕' }))
    await cancelButton.click()

    // Upload should be removed from the list
    await expect(page.getByText('test-document.pdf')).not.toBeVisible()
  })

  test('should show next steps after successful upload', async ({ page }) => {
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    await fileChooser.setFiles(TEST_FILES.pdf)

    await expect(page.getByText('Upload complete')).toBeVisible({ timeout: 10000 })
    
    // Check next steps guidance appears
    await expect(page.getByText('Next Steps')).toBeVisible()
    await expect(page.getByText(/Your documents have been uploaded successfully/)).toBeVisible()
    await expect(page.getByText(/You can now proceed to configure your exam settings/)).toBeVisible()
  })

  test('should support drag and drop', async ({ page }) => {
    // Create a data transfer object for drag and drop
    const dataTransfer = await page.evaluateHandle(() => new DataTransfer())
    
    // Simulate dropping a file (note: actual file dropping in E2E tests is complex)
    // This test verifies the drag states are properly handled
    
    const dropzone = page.locator('[data-testid="dropzone"]').or(page.getByText('Drag & drop files here'))
    
    // Simulate drag enter
    await dropzone.dispatchEvent('dragenter', { dataTransfer })
    await expect(page.getByText('Drop files here...')).toBeVisible()
    
    // Simulate drag leave
    await dropzone.dispatchEvent('dragleave', { dataTransfer })
    await expect(page.getByText('Drag & drop files here, or click to select')).toBeVisible()
  })

  test('should disable interface during upload', async ({ page }) => {
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /choose files/i }).click()
    const fileChooser = await fileChooserPromise

    await fileChooser.setFiles(TEST_FILES.pdf)

    // Interface should be disabled during upload
    await expect(page.getByRole('button', { name: /choose files/i })).toBeDisabled()
    
    // Wait for upload to complete
    await expect(page.getByText('Upload complete')).toBeVisible({ timeout: 10000 })
    
    // Interface should be re-enabled
    await expect(page.getByRole('button', { name: /choose files/i })).toBeEnabled()
  })
})