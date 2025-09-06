'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DataTable } from '@/components/ui/data-table'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Textarea } from '@/components/ui/textarea'
import { trpc } from '@/lib/trpc/client'
import { Loader2, CheckCircle, XCircle, AlertTriangle, Search } from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'

interface ContentValidationItem {
  id: string
  title: string
  subject: string
  topic: string
  validation_status: string
  quality_score: number | null
  last_validated: Date | null
  source_attribution: string
}

interface ValidationDialogProps {
  content: ContentValidationItem | null
  isOpen: boolean
  onClose: () => void
  onValidate: (contentId: string, validationTypes: string[]) => void
  isValidating: boolean
}

function ValidationDialog({ content, isOpen, onClose, onValidate, isValidating }: ValidationDialogProps) {
  const [selectedTypes, setSelectedTypes] = useState<string[]>(['ACCURACY', 'COMPLETENESS', 'ATTRIBUTION'])

  const handleValidate = () => {
    if (content) {
      onValidate(content.id, selectedTypes)
    }
  }

  const validationTypes = [
    { id: 'ACCURACY', label: 'Accuracy Check', description: 'Verify factual correctness' },
    { id: 'COMPLETENESS', label: 'Completeness Check', description: 'Ensure content is substantive' },
    { id: 'ATTRIBUTION', label: 'Attribution Check', description: 'Verify source attribution' }
  ]

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Validate Content</DialogTitle>
          <DialogDescription>
            Run validation checks on: {content?.title}
          </DialogDescription>
        </DialogHeader>

        {content && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <Label>Subject</Label>
                <div className="text-gray-600">{content.subject}</div>
              </div>
              <div>
                <Label>Topic</Label>
                <div className="text-gray-600">{content.topic}</div>
              </div>
            </div>

            <div>
              <Label>Source Attribution</Label>
              <div className="text-sm text-gray-600 bg-gray-50 p-2 rounded">
                {content.source_attribution}
              </div>
            </div>

            <div>
              <Label>Validation Types</Label>
              <div className="space-y-2 mt-2">
                {validationTypes.map((type) => (
                  <div key={type.id} className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id={type.id}
                      checked={selectedTypes.includes(type.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedTypes([...selectedTypes, type.id])
                        } else {
                          setSelectedTypes(selectedTypes.filter(t => t !== type.id))
                        }
                      }}
                      className="h-4 w-4"
                    />
                    <Label htmlFor={type.id} className="flex-1">
                      <div className="font-medium">{type.label}</div>
                      <div className="text-sm text-gray-500">{type.description}</div>
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end space-x-2">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button 
                onClick={handleValidate} 
                disabled={isValidating || selectedTypes.length === 0}
              >
                {isValidating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Run Validation
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default function ContentValidationDashboard() {
  const [selectedContent, setSelectedContent] = useState<ContentValidationItem | null>(null)
  const [validationDialogOpen, setValidationDialogOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  // Fetch pending content
  const { data: pendingContent, refetch: refetchPending } = trpc.content.getContentsPendingValidation.useQuery({
    limit: 100
  })

  // Validation mutation
  const validateContentMutation = trpc.content.validateContent.useMutation({
    onSuccess: () => {
      setValidationDialogOpen(false)
      setSelectedContent(null)
      refetchPending()
    }
  })

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'VALIDATED':
        return <CheckCircle className="h-4 w-4 text-green-500" />
      case 'REJECTED':
        return <XCircle className="h-4 w-4 text-red-500" />
      case 'PENDING':
        return <AlertTriangle className="h-4 w-4 text-yellow-500" />
      default:
        return <AlertTriangle className="h-4 w-4 text-gray-500" />
    }
  }

  const getQualityBadge = (score: number | null) => {
    if (score === null) return <Badge variant="secondary">Not Scored</Badge>
    if (score >= 0.8) return <Badge variant="default" className="bg-green-100 text-green-800">High ({(score * 100).toFixed(0)}%)</Badge>
    if (score >= 0.6) return <Badge variant="default" className="bg-yellow-100 text-yellow-800">Medium ({(score * 100).toFixed(0)}%)</Badge>
    return <Badge variant="destructive">Low ({(score * 100).toFixed(0)}%)</Badge>
  }

  const columns: ColumnDef<ContentValidationItem>[] = [
    {
      accessorKey: 'validation_status',
      header: 'Status',
      cell: ({ row }) => (
        <div className="flex items-center space-x-2">
          {getStatusIcon(row.getValue('validation_status'))}
          <span className="capitalize">{String(row.getValue('validation_status')).toLowerCase()}</span>
        </div>
      )
    },
    {
      accessorKey: 'title',
      header: 'Title',
      cell: ({ row }) => (
        <div className="max-w-[200px] truncate" title={row.getValue('title')}>
          {row.getValue('title')}
        </div>
      )
    },
    {
      accessorKey: 'subject',
      header: 'Subject'
    },
    {
      accessorKey: 'topic',
      header: 'Topic'
    },
    {
      accessorKey: 'quality_score',
      header: 'Quality',
      cell: ({ row }) => getQualityBadge(row.getValue('quality_score'))
    },
    {
      accessorKey: 'last_validated',
      header: 'Last Validated',
      cell: ({ row }) => {
        const date = row.getValue('last_validated') as Date | null
        return date ? new Date(date).toLocaleDateString() : 'Never'
      }
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSelectedContent(row.original)
            setValidationDialogOpen(true)
          }}
        >
          Validate
        </Button>
      )
    }
  ]

  const handleValidateContent = (contentId: string, validationTypes: string[]) => {
    validateContentMutation.mutate({
      contentId,
      validationTypes: validationTypes as ('ACCURACY' | 'COMPLETENESS' | 'ATTRIBUTION')[],
      forceRevalidation: true
    })
  }

  const filteredContent = pendingContent?.filter(content =>
    content.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    content.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
    content.topic.toLowerCase().includes(searchQuery.toLowerCase())
  ) || []

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Content Validation Dashboard</h1>
          <p className="text-gray-600">Manage content quality and validation status</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Validation</CardTitle>
            <AlertTriangle className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {filteredContent.filter(c => c.validation_status === 'PENDING').length}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Validated</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {filteredContent.filter(c => c.validation_status === 'VALIDATED').length}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Rejected</CardTitle>
            <XCircle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {filteredContent.filter(c => c.validation_status === 'REJECTED').length}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Content Items</CardTitle>
          <CardDescription>
            Review and validate educational content for quality assurance
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-2 mb-4">
            <Search className="h-4 w-4 text-gray-500" />
            <Input
              placeholder="Search content..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="max-w-sm"
            />
          </div>

          {filteredContent.length > 0 ? (
            <DataTable
              columns={columns}
              data={filteredContent}
              searchKey="title"
            />
          ) : (
            <div className="text-center py-8 text-gray-500">
              No content items found
            </div>
          )}
        </CardContent>
      </Card>

      <ValidationDialog
        content={selectedContent}
        isOpen={validationDialogOpen}
        onClose={() => {
          setValidationDialogOpen(false)
          setSelectedContent(null)
        }}
        onValidate={handleValidateContent}
        isValidating={validateContentMutation.isPending}
      />

      {validateContentMutation.error && (
        <Alert variant="destructive">
          <AlertDescription>
            {validateContentMutation.error.message}
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}