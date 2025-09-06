"use client"

import React from 'react'
import { UploadInterface } from '@/components/upload/UploadInterface'
export default function UploadPage() {
  const handleUploadComplete = (documentId: string, fileName: string) => {
    console.log('Upload completed:', { documentId, fileName })
    // You could redirect to a processing page or show additional options
    // router.push(`/documents/${documentId}/process`)
  }

  return (
    <div className="container max-w-4xl mx-auto py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Upload Documents</h1>
        <p className="mt-2 text-gray-600">
          Upload your study materials to generate personalized exam questions.
        </p>
      </div>
      
      <UploadInterface 
        onUploadComplete={handleUploadComplete}
        className="max-w-2xl mx-auto"
      />
    </div>
  )
}