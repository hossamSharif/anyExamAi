import { create } from 'zustand'

interface UploadProgress {
  fileId: string
  fileName: string
  progress: number
  status: 'uploading' | 'completed' | 'error'
  documentId?: string
  error?: string
}

interface UploadStore {
  uploads: Record<string, UploadProgress>
  addUpload: (file: File) => string
  updateProgress: (fileId: string, progress: number) => void
  completeUpload: (fileId: string, documentId: string) => void
  setError: (fileId: string, error: string) => void
  removeUpload: (fileId: string) => void
}

const useUploadStore = create<UploadStore>((set) => ({
  uploads: {},
  
  addUpload: (file: File) => {
    const fileId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    set(state => ({
      uploads: {
        ...state.uploads,
        [fileId]: {
          fileId,
          fileName: file.name,
          progress: 0,
          status: 'uploading'
        }
      }
    }))
    return fileId
  },
  
  updateProgress: (fileId: string, progress: number) => {
    set(state => ({
      uploads: {
        ...state.uploads,
        [fileId]: {
          ...state.uploads[fileId],
          progress
        }
      }
    }))
  },
  
  completeUpload: (fileId: string, documentId: string) => {
    set(state => ({
      uploads: {
        ...state.uploads,
        [fileId]: {
          ...state.uploads[fileId],
          progress: 100,
          status: 'completed',
          documentId
        }
      }
    }))
  },
  
  setError: (fileId: string, error: string) => {
    set(state => ({
      uploads: {
        ...state.uploads,
        [fileId]: {
          ...state.uploads[fileId],
          status: 'error',
          error
        }
      }
    }))
  },
  
  removeUpload: (fileId: string) => {
    set(state => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { [fileId]: removed, ...rest } = state.uploads
      return { uploads: rest }
    })
  }
}))

export { useUploadStore, type UploadProgress }