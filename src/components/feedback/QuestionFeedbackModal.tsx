'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { trpc } from '@/lib/trpc/client'
import { MessageSquareIcon, CheckCircle, AlertTriangle, XCircle } from 'lucide-react'

interface QuestionFeedbackModalProps {
  questionId: string
  questionText: string
  onFeedbackSubmitted?: () => void
}

interface FeedbackFormData {
  feedbackType: 'ACCURACY' | 'CLARITY' | 'DIFFICULTY' | 'RELEVANCE'
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  description: string
  additionalContext: string
}

export default function QuestionFeedbackModal({
  questionId,
  questionText,
  onFeedbackSubmitted
}: QuestionFeedbackModalProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [formData, setFormData] = useState<FeedbackFormData>({
    feedbackType: 'ACCURACY',
    severity: 'MEDIUM',
    description: '',
    additionalContext: ''
  })

  // Submit feedback mutation
  const submitFeedbackMutation = trpc.feedback.submitQuestionFeedback.useMutation({
    onSuccess: () => {
      setIsOpen(false)
      setFormData({
        feedbackType: 'ACCURACY',
        severity: 'MEDIUM',
        description: '',
        additionalContext: ''
      })
      if (onFeedbackSubmitted) {
        onFeedbackSubmitted()
      }
    }
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.description.trim()) {
      return
    }

    submitFeedbackMutation.mutate({
      questionId,
      feedbackType: formData.feedbackType,
      description: formData.description,
      severity: formData.severity,
      additionalContext: formData.additionalContext
    })
  }

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'CRITICAL':
        return 'bg-red-100 text-red-800 border-red-200'
      case 'HIGH':
        return 'bg-orange-100 text-orange-800 border-orange-200'
      case 'MEDIUM':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'LOW':
        return 'bg-blue-100 text-blue-800 border-blue-200'
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'CRITICAL':
        return <XCircle className="h-4 w-4" />
      case 'HIGH':
        return <AlertTriangle className="h-4 w-4" />
      case 'MEDIUM':
        return <AlertTriangle className="h-4 w-4" />
      case 'LOW':
        return <CheckCircle className="h-4 w-4" />
      default:
        return <AlertTriangle className="h-4 w-4" />
    }
  }

  const feedbackTypes = [
    {
      value: 'ACCURACY' as const,
      label: 'Accuracy Issue',
      description: 'The question or answer contains factual errors'
    },
    {
      value: 'CLARITY' as const,
      label: 'Clarity Issue',
      description: 'The question is confusing or poorly worded'
    },
    {
      value: 'DIFFICULTY' as const,
      label: 'Difficulty Issue',
      description: 'The difficulty level seems inappropriate'
    },
    {
      value: 'RELEVANCE' as const,
      label: 'Relevance Issue',
      description: 'The question is not relevant to the topic'
    }
  ]

  const severityLevels = [
    {
      value: 'LOW' as const,
      label: 'Low',
      description: 'Minor issue that could be improved'
    },
    {
      value: 'MEDIUM' as const,
      label: 'Medium',
      description: 'Noticeable issue that affects quality'
    },
    {
      value: 'HIGH' as const,
      label: 'High',
      description: 'Significant issue that needs attention'
    },
    {
      value: 'CRITICAL' as const,
      label: 'Critical',
      description: 'Serious issue that makes question unusable'
    }
  ]

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <MessageSquareIcon className="h-4 w-4 mr-2" />
          Report Issue
        </Button>
      </DialogTrigger>

      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Report Question Issue</DialogTitle>
          <DialogDescription>
            Help us improve question quality by reporting issues you encounter.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Question Preview */}
          <div className="bg-gray-50 p-4 rounded-lg">
            <Label className="text-sm font-medium text-gray-700">Question</Label>
            <div className="mt-2 text-sm">
              {questionText.length > 200 
                ? questionText.substring(0, 200) + '...' 
                : questionText}
            </div>
          </div>

          {/* Feedback Type */}
          <div>
            <Label className="text-base font-medium">Issue Type</Label>
            <div className="grid grid-cols-1 gap-3 mt-3">
              {feedbackTypes.map((type) => (
                <div key={type.value} className="relative">
                  <input
                    type="radio"
                    id={`type-${type.value}`}
                    name="feedbackType"
                    value={type.value}
                    checked={formData.feedbackType === type.value}
                    onChange={(e) => setFormData(prev => ({ 
                      ...prev, 
                      feedbackType: e.target.value as any 
                    }))}
                    className="sr-only peer"
                  />
                  <Label 
                    htmlFor={`type-${type.value}`}
                    className="flex items-start p-4 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50 peer-checked:border-blue-500 peer-checked:ring-2 peer-checked:ring-blue-500/20"
                  >
                    <div className="flex-1">
                      <div className="font-medium text-gray-900">{type.label}</div>
                      <div className="text-sm text-gray-500 mt-1">{type.description}</div>
                    </div>
                  </Label>
                </div>
              ))}
            </div>
          </div>

          {/* Severity */}
          <div>
            <Label className="text-base font-medium">Severity Level</Label>
            <div className="grid grid-cols-2 gap-3 mt-3">
              {severityLevels.map((severity) => (
                <div key={severity.value} className="relative">
                  <input
                    type="radio"
                    id={`severity-${severity.value}`}
                    name="severity"
                    value={severity.value}
                    checked={formData.severity === severity.value}
                    onChange={(e) => setFormData(prev => ({ 
                      ...prev, 
                      severity: e.target.value as any 
                    }))}
                    className="sr-only peer"
                  />
                  <Label 
                    htmlFor={`severity-${severity.value}`}
                    className={`flex items-center p-3 border rounded-lg cursor-pointer hover:bg-opacity-80 peer-checked:ring-2 peer-checked:ring-offset-1 ${
                      formData.severity === severity.value 
                        ? `${getSeverityColor(severity.value)} ring-2` 
                        : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    {getSeverityIcon(severity.value)}
                    <div className="ml-3 flex-1">
                      <div className="font-medium">{severity.label}</div>
                      <div className="text-xs opacity-70 mt-1">{severity.description}</div>
                    </div>
                  </Label>
                </div>
              ))}
            </div>
          </div>

          {/* Description */}
          <div>
            <Label htmlFor="description">Issue Description *</Label>
            <Textarea
              id="description"
              placeholder="Please describe the issue in detail. What specifically is wrong with this question?"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              className="mt-2"
              rows={4}
              required
            />
            <div className="text-xs text-gray-500 mt-1">
              {formData.description.length}/1000 characters
            </div>
          </div>

          {/* Additional Context */}
          <div>
            <Label htmlFor="additionalContext">Additional Context (Optional)</Label>
            <Textarea
              id="additionalContext"
              placeholder="Any additional information that might help us understand the issue..."
              value={formData.additionalContext}
              onChange={(e) => setFormData(prev => ({ ...prev, additionalContext: e.target.value }))}
              className="mt-2"
              rows={2}
            />
          </div>

          {/* Error Display */}
          {submitFeedbackMutation.error && (
            <Alert variant="destructive">
              <AlertDescription>
                {submitFeedbackMutation.error.message}
              </AlertDescription>
            </Alert>
          )}

          {/* Form Actions */}
          <div className="flex justify-end space-x-3 pt-4 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOpen(false)}
              disabled={submitFeedbackMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!formData.description.trim() || submitFeedbackMutation.isPending}
            >
              {submitFeedbackMutation.isPending ? 'Submitting...' : 'Submit Feedback'}
            </Button>
          </div>
        </form>

        {/* Success Message */}
        {submitFeedbackMutation.isSuccess && (
          <Alert className="mt-4">
            <CheckCircle className="h-4 w-4" />
            <AlertDescription>
              Thank you for your feedback! We'll review the issue and take appropriate action.
            </AlertDescription>
          </Alert>
        )}
      </DialogContent>
    </Dialog>
  )
}