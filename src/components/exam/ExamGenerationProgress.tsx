'use client'

import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { 
  Loader2, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  FileText, 
  Brain,
  AlertTriangle,
  X
} from 'lucide-react'
import type { ExamGenerationProgressProps } from '@/types/exam-configuration'

const PROGRESS_STEPS = [
  { key: 'INITIALIZING', label: 'Initializing', icon: Loader2 },
  { key: 'SEARCHING_CONTENT', label: 'Searching Content', icon: FileText },
  { key: 'GENERATING_QUESTIONS', label: 'Generating Questions', icon: Brain },
  { key: 'VALIDATING_QUESTIONS', label: 'Validating Questions', icon: CheckCircle2 },
  { key: 'STORING_EXAM', label: 'Storing Exam', icon: FileText },
  { key: 'COMPLETED', label: 'Completed', icon: CheckCircle2 },
  { key: 'ERROR', label: 'Error', icon: XCircle }
]

export function ExamGenerationProgress({ 
  isOpen, 
  onClose, 
  progress, 
  onCancel 
}: ExamGenerationProgressProps) {
  const [startTime, setStartTime] = useState<Date | null>(null)
  const [elapsedTime, setElapsedTime] = useState(0)

  // Start timing when modal opens
  useEffect(() => {
    if (isOpen && !startTime) {
      setStartTime(new Date())
    }
  }, [isOpen, startTime])

  // Update elapsed time
  useEffect(() => {
    if (!startTime || !isOpen) return

    const interval = setInterval(() => {
      setElapsedTime(Math.floor((Date.now() - startTime.getTime()) / 1000))
    }, 1000)

    return () => clearInterval(interval)
  }, [startTime, isOpen])

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setStartTime(null)
      setElapsedTime(0)
    }
  }, [isOpen])

  const currentStepIndex = PROGRESS_STEPS.findIndex(step => step.key === progress.currentStep)
  const currentStepConfig = PROGRESS_STEPS[currentStepIndex] || PROGRESS_STEPS[0]
  const CurrentStepIcon = currentStepConfig.icon

  const isCompleted = progress.currentStep === 'COMPLETED'
  const isError = progress.currentStep === 'ERROR'
  const isInProgress = !isCompleted && !isError

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const handleCancel = () => {
    if (onCancel && progress.canCancel) {
      onCancel()
    }
  }

  const handleClose = () => {
    if (!isInProgress || !progress.canCancel) {
      onClose()
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl" onPointerDownOutside={(e) => {
        if (isInProgress && progress.canCancel) {
          e.preventDefault()
        }
      }}>
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <CurrentStepIcon className={`h-5 w-5 ${
              isInProgress ? 'animate-spin text-blue-500' : 
              isCompleted ? 'text-green-500' : 
              isError ? 'text-red-500' : 
              'text-gray-500'
            }`} />
            <span>Exam Generation</span>
            {isInProgress && (
              <Badge variant="secondary" className="text-xs">
                In Progress
              </Badge>
            )}
            {isCompleted && (
              <Badge variant="default" className="text-xs bg-green-500">
                Completed
              </Badge>
            )}
            {isError && (
              <Badge variant="destructive" className="text-xs">
                Error
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            {isCompleted ? 'Your exam has been generated successfully!' :
             isError ? 'An error occurred during exam generation.' :
             'Please wait while we generate your custom exam questions...'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Overall Progress */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center justify-between">
                <span>Overall Progress</span>
                <div className="flex items-center space-x-2 text-sm text-gray-600">
                  <Clock className="h-4 w-4" />
                  <span>{formatTime(elapsedTime)}</span>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex justify-between items-center text-sm">
                  <span>{progress.message}</span>
                  <span className="font-semibold">{Math.round(progress.overallProgress)}%</span>
                </div>
                <Progress value={progress.overallProgress} className="h-2" />
              </div>
            </CardContent>
          </Card>

          {/* Step Progress */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Generation Steps</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {PROGRESS_STEPS.filter(step => step.key !== 'ERROR').map((step, index) => {
                  const StepIcon = step.icon
                  const isCurrentStep = progress.currentStep === step.key
                  const isCompletedStep = index < currentStepIndex || (isCompleted && step.key === 'COMPLETED')
                  const isUpcoming = index > currentStepIndex && !isCompleted

                  return (
                    <div 
                      key={step.key}
                      className={`flex items-center space-x-3 p-2 rounded-lg transition-colors ${
                        isCurrentStep ? 'bg-blue-50 border border-blue-200' :
                        isCompletedStep ? 'bg-green-50' :
                        'bg-gray-50'
                      }`}
                    >
                      <div className={`flex items-center justify-center w-8 h-8 rounded-full ${
                        isCurrentStep ? 'bg-blue-500 text-white' :
                        isCompletedStep ? 'bg-green-500 text-white' :
                        'bg-gray-300 text-gray-600'
                      }`}>
                        <StepIcon className={`h-4 w-4 ${
                          isCurrentStep ? 'animate-spin' : ''
                        }`} />
                      </div>
                      
                      <div className="flex-1">
                        <div className="font-medium text-sm">
                          {step.label}
                        </div>
                        {isCurrentStep && (
                          <div className="text-xs text-gray-600 mt-1">
                            {Math.round(progress.stepProgress)}% complete
                          </div>
                        )}
                      </div>
                      
                      <div>
                        {isCompletedStep && <CheckCircle2 className="h-4 w-4 text-green-500" />}
                        {isCurrentStep && (
                          <div className="text-xs font-semibold text-blue-600">
                            {Math.round(progress.stepProgress)}%
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* Questions Generated Counter */}
          <Card className="border-l-4 border-l-blue-500">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-lg font-semibold">Questions Generated</div>
                  <div className="text-sm text-gray-600">AI-powered question creation</div>
                </div>
                <div className="text-3xl font-bold text-blue-600">
                  {progress.questionsGenerated}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Errors and Warnings */}
          {progress.errors.length > 0 && (
            <Card className="border-l-4 border-l-red-500">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center space-x-2">
                  <AlertTriangle className="h-5 w-5 text-red-500" />
                  <span>Issues Encountered</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {progress.errors.map((error, index) => (
                    <div key={index} className="text-sm text-red-700 bg-red-50 p-2 rounded">
                      {error}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Success Message */}
          {isCompleted && (
            <Card className="border-l-4 border-l-green-500 bg-green-50">
              <CardContent className="pt-6">
                <div className="flex items-center space-x-3">
                  <CheckCircle2 className="h-6 w-6 text-green-500" />
                  <div>
                    <div className="font-semibold text-green-800">Exam Generated Successfully!</div>
                    <div className="text-sm text-green-700">
                      Your custom exam is ready. Generated {progress.questionsGenerated} questions in {formatTime(elapsedTime)}.
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Error Message */}
          {isError && (
            <Card className="border-l-4 border-l-red-500 bg-red-50">
              <CardContent className="pt-6">
                <div className="flex items-center space-x-3">
                  <XCircle className="h-6 w-6 text-red-500" />
                  <div>
                    <div className="font-semibold text-red-800">Generation Failed</div>
                    <div className="text-sm text-red-700">
                      {progress.message}. Please try again or contact support if the problem persists.
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex justify-between items-center pt-4 border-t">
          <div className="text-sm text-gray-500">
            {isInProgress ? 'Generation in progress...' : 
             isCompleted ? `Completed in ${formatTime(elapsedTime)}` : 
             'Generation failed'}
          </div>
          
          <div className="flex space-x-3">
            {isInProgress && progress.canCancel && (
              <Button variant="outline" onClick={handleCancel}>
                Cancel
              </Button>
            )}
            
            <Button 
              onClick={handleClose}
              disabled={isInProgress && progress.canCancel}
              variant={isCompleted ? 'default' : isError ? 'destructive' : 'outline'}
            >
              {isCompleted ? 'Continue' : isError ? 'Close' : 'Close'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}