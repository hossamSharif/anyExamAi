'use client'

import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Clock, FileText, Target, Settings } from 'lucide-react'
import type { 
  ExamConfigurationModalProps,
  ExamConfiguration,
  DifficultyDistribution,
  QuestionTypePreferences
} from '@/types/exam-configuration'

const QUESTION_TYPES = [
  { 
    id: 'multipleChoice' as const, 
    label: 'Multiple Choice', 
    description: 'Quick assessment with predefined answers',
    icon: Target 
  },
  { 
    id: 'shortAnswer' as const, 
    label: 'Short Answer', 
    description: 'Brief written responses (1-3 sentences)',
    icon: FileText 
  },
  { 
    id: 'essay' as const, 
    label: 'Essay', 
    description: 'Extended written responses and analysis',
    icon: Settings 
  }
]

// Calculate estimated duration based on question count and types
function calculateDuration(questionCount: number, preferences: QuestionTypePreferences): number {
  const baseMinutesPerQuestion = {
    multipleChoice: 1.5,
    shortAnswer: 3,
    essay: 8
  }
  
  const enabledTypes = Object.entries(preferences)
    .filter(([_, enabled]) => enabled)
    .map(([type, _]) => type as keyof QuestionTypePreferences)
  
  if (enabledTypes.length === 0) return questionCount * 2 // fallback
  
  const avgTimePerQuestion = enabledTypes.reduce((sum, type) => {
    return sum + baseMinutesPerQuestion[type]
  }, 0) / enabledTypes.length
  
  return Math.round(questionCount * avgTimePerQuestion)
}

export function ExamConfigurationModal({ 
  isOpen, 
  onClose, 
  selectedTopics, 
  onConfigurationComplete 
}: ExamConfigurationModalProps) {
  const [questionCount, setQuestionCount] = useState([25])
  const [difficultyDistribution, setDifficultyDistribution] = useState<DifficultyDistribution>({
    easy: 30,
    medium: 50,
    hard: 20
  })
  const [questionTypePreferences, setQuestionTypePreferences] = useState<QuestionTypePreferences>({
    multipleChoice: true,
    shortAnswer: true,
    essay: false
  })
  
  const estimatedDuration = calculateDuration(questionCount[0], questionTypePreferences)

  useEffect(() => {
    if (isOpen) {
      // Reset to defaults when modal opens
      setQuestionCount([25])
      setDifficultyDistribution({
        easy: 30,
        medium: 50,
        hard: 20
      })
      setQuestionTypePreferences({
        multipleChoice: true,
        shortAnswer: true,
        essay: false
      })
    }
  }, [isOpen])

  const handleDifficultyChange = (difficulty: keyof DifficultyDistribution, value: number) => {
    setDifficultyDistribution(prev => {
      const newDist = { ...prev, [difficulty]: value }
      
      // Ensure the total is always 100%
      const total = newDist.easy + newDist.medium + newDist.hard
      if (total !== 100) {
        // Adjust other values proportionally
        const otherKeys = Object.keys(newDist).filter(k => k !== difficulty) as Array<keyof DifficultyDistribution>
        const otherTotal = total - value
        const adjustment = (100 - value) / otherTotal
        
        otherKeys.forEach(key => {
          newDist[key] = Math.round(newDist[key] * adjustment)
        })
        
        // Fine-tune to exactly 100%
        const finalTotal = newDist.easy + newDist.medium + newDist.hard
        if (finalTotal !== 100) {
          newDist.medium += 100 - finalTotal
        }
      }
      
      return newDist
    })
  }

  const handleQuestionTypeChange = (type: keyof QuestionTypePreferences, checked: boolean) => {
    setQuestionTypePreferences(prev => ({
      ...prev,
      [type]: checked
    }))
  }

  const isConfigurationValid = () => {
    return Object.values(questionTypePreferences).some(enabled => enabled) && selectedTopics.length > 0
  }

  const handleSubmit = () => {
    if (!isConfigurationValid()) return

    const configuration: ExamConfiguration = {
      questionCount: questionCount[0],
      estimatedDurationMinutes: estimatedDuration,
      difficultyDistribution,
      questionTypePreferences,
      selectedTopics
    }

    onConfigurationComplete(configuration)
    onClose()
  }

  const enabledQuestionTypes = Object.entries(questionTypePreferences)
    .filter(([_, enabled]) => enabled)
    .length

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <Settings className="h-5 w-5" />
            <span>Configure Your Exam</span>
          </DialogTitle>
          <DialogDescription>
            Customize your exam settings to create the perfect practice test from your selected topics.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Selected Topics Summary */}
          <Card className="border-blue-200 bg-blue-50/30">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Selected Topics</CardTitle>
              <CardDescription>
                Your exam will be generated from content related to these topics
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {selectedTopics.map((topic) => (
                  <Badge key={topic} variant="default">
                    {topic}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Question Count */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FileText className="h-4 w-4" />
                <span>Exam Length</span>
              </CardTitle>
              <CardDescription>
                Choose the number of questions for your practice exam
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <Label htmlFor="question-count">Number of Questions</Label>
                  <div className="flex items-center space-x-2">
                    <span className="text-2xl font-bold text-blue-600">{questionCount[0]}</span>
                    <span className="text-sm text-gray-500">questions</span>
                  </div>
                </div>
                <Slider
                  id="question-count"
                  min={5}
                  max={50}
                  step={5}
                  value={questionCount}
                  onValueChange={setQuestionCount}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-gray-500">
                  <span>5 questions</span>
                  <span>50 questions</span>
                </div>
              </div>
              
              <div className="bg-gray-50 p-3 rounded-lg">
                <div className="flex items-center space-x-2 text-sm">
                  <Clock className="h-4 w-4 text-gray-600" />
                  <span className="font-medium">Estimated Duration:</span>
                  <span className="font-bold text-green-600">{estimatedDuration} minutes</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Question Types */}
          <Card>
            <CardHeader>
              <CardTitle>Question Types</CardTitle>
              <CardDescription>
                Select the types of questions you want in your exam
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4">
                {QUESTION_TYPES.map(({ id, label, description, icon: Icon }) => (
                  <div key={id} className="flex items-start space-x-3">
                    <Checkbox
                      id={id}
                      checked={questionTypePreferences[id]}
                      onCheckedChange={(checked) => 
                        handleQuestionTypeChange(id, checked === true)
                      }
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="flex items-center space-x-2">
                        <Icon className="h-4 w-4 text-gray-600" />
                        <Label htmlFor={id} className="font-medium cursor-pointer">
                          {label}
                        </Label>
                      </div>
                      <p className="text-sm text-gray-500 mt-1">{description}</p>
                    </div>
                  </div>
                ))}
              </div>
              
              {enabledQuestionTypes === 0 && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-700">
                    Please select at least one question type to continue.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Difficulty Distribution */}
          <Card>
            <CardHeader>
              <CardTitle>Difficulty Balance</CardTitle>
              <CardDescription>
                Adjust the distribution of question difficulty levels
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="easy-difficulty">Easy Questions</Label>
                    <span className="text-lg font-semibold text-green-600">
                      {difficultyDistribution.easy}%
                    </span>
                  </div>
                  <Slider
                    id="easy-difficulty"
                    min={0}
                    max={100}
                    step={5}
                    value={[difficultyDistribution.easy]}
                    onValueChange={([value]) => handleDifficultyChange('easy', value)}
                    className="w-full"
                  />
                </div>
                
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="medium-difficulty">Medium Questions</Label>
                    <span className="text-lg font-semibold text-yellow-600">
                      {difficultyDistribution.medium}%
                    </span>
                  </div>
                  <Slider
                    id="medium-difficulty"
                    min={0}
                    max={100}
                    step={5}
                    value={[difficultyDistribution.medium]}
                    onValueChange={([value]) => handleDifficultyChange('medium', value)}
                    className="w-full"
                  />
                </div>
                
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="hard-difficulty">Hard Questions</Label>
                    <span className="text-lg font-semibold text-red-600">
                      {difficultyDistribution.hard}%
                    </span>
                  </div>
                  <Slider
                    id="hard-difficulty"
                    min={0}
                    max={100}
                    step={5}
                    value={[difficultyDistribution.hard]}
                    onValueChange={([value]) => handleDifficultyChange('hard', value)}
                    className="w-full"
                  />
                </div>
              </div>

              {/* Difficulty Distribution Visual */}
              <div className="space-y-2">
                <Label>Distribution Overview</Label>
                <div className="flex rounded-lg overflow-hidden border h-6">
                  <div 
                    className="bg-green-500" 
                    style={{ width: `${difficultyDistribution.easy}%` }}
                  />
                  <div 
                    className="bg-yellow-500" 
                    style={{ width: `${difficultyDistribution.medium}%` }}
                  />
                  <div 
                    className="bg-red-500" 
                    style={{ width: `${difficultyDistribution.hard}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-gray-600">
                  <span>Easy: {difficultyDistribution.easy}%</span>
                  <span>Medium: {difficultyDistribution.medium}%</span>
                  <span>Hard: {difficultyDistribution.hard}%</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-between items-center pt-4 border-t">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <div className="flex items-center space-x-3">
            <div className="text-sm text-gray-600">
              <Clock className="h-4 w-4 inline mr-1" />
              ~{estimatedDuration} min exam
            </div>
            <Button 
              onClick={handleSubmit}
              disabled={!isConfigurationValid()}
              className="min-w-[140px]"
            >
              Generate Exam
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}