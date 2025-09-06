'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { trpc } from '@/lib/trpc/client'
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts'
import { TrendingUp, TrendingDown, Minus, RefreshCw, AlertTriangle } from 'lucide-react'

interface QuestionQualityMetricsProps {
  examId: string
}

export default function QuestionQualityMetrics({ examId }: QuestionQualityMetricsProps) {
  const [regenerating, setRegenerating] = useState(false)

  // Fetch quality report
  const { data: qualityReport, refetch: refetchReport, isLoading } = trpc.exams.getQuestionQualityMetrics.useQuery({
    examId
  })

  // Fetch quality thresholds
  const { data: thresholds } = trpc.exams.getQualityThresholds.useQuery()

  // Regenerate low quality questions mutation
  const regenerateMutation = trpc.exams.regenerateLowQualityQuestions.useMutation({
    onSuccess: (result) => {
      setRegenerating(false)
      refetchReport()
    },
    onError: () => {
      setRegenerating(false)
    }
  })

  const handleRegenerateLowQuality = async () => {
    setRegenerating(true)
    regenerateMutation.mutate({ examId, qualityThreshold: 0.4 })
  }

  const getQualityColor = (score: number) => {
    if (score >= 0.8) return 'text-green-600 bg-green-100'
    if (score >= 0.6) return 'text-yellow-600 bg-yellow-100'
    return 'text-red-600 bg-red-100'
  }

  const getQualityIcon = (score: number) => {
    if (score >= 0.8) return <TrendingUp className="h-4 w-4" />
    if (score >= 0.6) return <Minus className="h-4 w-4" />
    return <TrendingDown className="h-4 w-4" />
  }

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'IMPROVING':
        return <TrendingUp className="h-4 w-4 text-green-500" />
      case 'DECLINING':
        return <TrendingDown className="h-4 w-4 text-red-500" />
      default:
        return <Minus className="h-4 w-4 text-gray-500" />
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded mb-4"></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-32 bg-gray-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!qualityReport) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          No quality data available for this exam.
        </AlertDescription>
      </Alert>
    )
  }

  const metricsData = [
    {
      name: 'Accuracy',
      value: Math.round(qualityReport.metrics_breakdown.accuracy_avg * 100),
      color: '#10B981'
    },
    {
      name: 'Clarity',
      value: Math.round(qualityReport.metrics_breakdown.clarity_avg * 100),
      color: '#3B82F6'
    },
    {
      name: 'Relevance',
      value: Math.round(qualityReport.metrics_breakdown.relevance_avg * 100),
      color: '#8B5CF6'
    },
    {
      name: 'Confidence',
      value: Math.round(qualityReport.metrics_breakdown.confidence_avg * 100),
      color: '#F59E0B'
    }
  ]

  const qualityDistribution = [
    {
      name: 'High Quality',
      value: qualityReport.summary.high_quality_percentage,
      color: '#10B981'
    },
    {
      name: 'Medium Quality',
      value: 100 - qualityReport.summary.high_quality_percentage - qualityReport.summary.low_quality_percentage,
      color: '#F59E0B'
    },
    {
      name: 'Low Quality',
      value: qualityReport.summary.low_quality_percentage,
      color: '#EF4444'
    }
  ]

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Question Quality Analytics</h2>
          <p className="text-gray-600">Comprehensive quality assessment for exam questions</p>
        </div>
        <Button
          onClick={handleRegenerateLowQuality}
          disabled={regenerating}
          variant="outline"
        >
          {regenerating && <RefreshCw className="h-4 w-4 mr-2 animate-spin" />}
          Regenerate Low Quality
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Overall Quality</CardTitle>
            {getQualityIcon(qualityReport.summary.average_quality)}
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round(qualityReport.summary.average_quality * 100)}%
            </div>
            <Badge 
              variant="secondary" 
              className={getQualityColor(qualityReport.summary.average_quality)}
            >
              {qualityReport.summary.average_quality >= 0.8 ? 'Excellent' :
               qualityReport.summary.average_quality >= 0.6 ? 'Good' : 'Needs Improvement'}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Questions</CardTitle>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{qualityReport.summary.total_questions}</div>
            <p className="text-xs text-gray-600">
              {Math.round(qualityReport.summary.high_quality_percentage)}% high quality
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Low Quality</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {Math.round(qualityReport.summary.low_quality_percentage)}%
            </div>
            <p className="text-xs text-gray-600">
              May need regeneration
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Quality Trend</CardTitle>
            {getTrendIcon(qualityReport.summary.trend_direction)}
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold capitalize">
              {qualityReport.summary.trend_direction.toLowerCase()}
            </div>
            <p className="text-xs text-gray-600">
              Over time
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quality Metrics Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Quality Metrics Breakdown</CardTitle>
            <CardDescription>
              Performance across different quality dimensions
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={metricsData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip 
                  formatter={(value) => [`${value}%`, 'Score']}
                />
                <Bar 
                  dataKey="value" 
                  fill="#3B82F6"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quality Distribution</CardTitle>
            <CardDescription>
              Distribution of questions by quality level
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={qualityDistribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, value }) => `${name}: ${Math.round(value)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {qualityDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => [`${Math.round(value as number)}%`, 'Percentage']} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Quality Thresholds */}
      {thresholds && (
        <Card>
          <CardHeader>
            <CardTitle>Quality Thresholds</CardTitle>
            <CardDescription>
              Current quality standards and thresholds
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <Label className="text-sm font-medium">Minimum Overall</Label>
                <Progress value={thresholds.minimum_overall * 100} className="mt-2" />
                <span className="text-xs text-gray-600">{Math.round(thresholds.minimum_overall * 100)}%</span>
              </div>
              <div>
                <Label className="text-sm font-medium">Minimum Accuracy</Label>
                <Progress value={thresholds.minimum_accuracy * 100} className="mt-2" />
                <span className="text-xs text-gray-600">{Math.round(thresholds.minimum_accuracy * 100)}%</span>
              </div>
              <div>
                <Label className="text-sm font-medium">Auto-Reject Threshold</Label>
                <Progress value={thresholds.auto_reject_threshold * 100} className="mt-2" />
                <span className="text-xs text-gray-600">{Math.round(thresholds.auto_reject_threshold * 100)}%</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Problematic Content */}
      {qualityReport.problematic_content.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Areas Needing Attention</CardTitle>
            <CardDescription>
              Content areas with quality issues
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {qualityReport.problematic_content.map((item, index) => (
                <div key={index} className="border rounded p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h4 className="font-medium">{item.subject} - {item.topic}</h4>
                      <p className="text-sm text-gray-600">{item.question_count} questions</p>
                    </div>
                    <Badge variant={item.average_score >= 0.6 ? "default" : "destructive"}>
                      {Math.round(item.average_score * 100)}% avg
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {item.common_issues.map((issue, idx) => (
                      <Badge key={idx} variant="outline" className="text-xs">
                        {issue}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Regeneration Result */}
      {regenerateMutation.data && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            Regeneration complete: {regenerateMutation.data.questionsEvaluated} questions evaluated, 
            {regenerateMutation.data.questionsRegenerated} marked for regeneration.
            {regenerateMutation.data.errors.length > 0 && (
              <div className="mt-2 text-red-600">
                Errors: {regenerateMutation.data.errors.join(', ')}
              </div>
            )}
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}