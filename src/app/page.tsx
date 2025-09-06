import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { BookOpen, Brain, TrendingUp, FileText, Clock, Target } from 'lucide-react'

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Hero Section */}
      <div className="container mx-auto px-4 py-16">
        <div className="text-center mb-16">
          <div className="mb-4">
            <Brain className="w-16 h-16 mx-auto text-blue-600" />
          </div>
          <h1 className="text-5xl font-bold text-gray-900 mb-6">
            AnyExam AI
            <span className="block text-blue-600">Student Portal</span>
          </h1>
          <p className="text-xl text-gray-600 mb-8 max-w-2xl mx-auto">
            Transform your documents into personalized exams with AI. 
            Upload your study materials and get instant, adaptive assessments.
          </p>
          
          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12">
            <Button asChild size="lg" className="bg-blue-600 hover:bg-blue-700">
              <Link href="/login">
                Sign In to Your Account
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/register">
                Create Free Account
              </Link>
            </Button>
          </div>
          
          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-3xl mx-auto mb-16">
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">AI-Powered</div>
              <div className="text-gray-600">Smart exam generation</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">Instant</div>
              <div className="text-gray-600">Real-time feedback</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">Adaptive</div>
              <div className="text-gray-600">Personalized learning</div>
            </div>
          </div>
        </div>
        
        {/* Features Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 mb-16">
          <Card className="border-0 shadow-lg">
            <CardHeader>
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                <FileText className="w-6 h-6 text-blue-600" />
              </div>
              <CardTitle>Document Upload</CardTitle>
              <CardDescription>
                Upload PDFs, Word docs, or text files to generate exams automatically
              </CardDescription>
            </CardHeader>
          </Card>
          
          <Card className="border-0 shadow-lg">
            <CardHeader>
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                <Brain className="w-6 h-6 text-green-600" />
              </div>
              <CardTitle>AI-Generated Questions</CardTitle>
              <CardDescription>
                Multiple choice, true/false, and short answer questions tailored to your content
              </CardDescription>
            </CardHeader>
          </Card>
          
          <Card className="border-0 shadow-lg">
            <CardHeader>
              <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                <Clock className="w-6 h-6 text-purple-600" />
              </div>
              <CardTitle>Instant Feedback</CardTitle>
              <CardDescription>
                Get immediate results with detailed explanations and learning insights
              </CardDescription>
            </CardHeader>
          </Card>
          
          <Card className="border-0 shadow-lg">
            <CardHeader>
              <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                <TrendingUp className="w-6 h-6 text-orange-600" />
              </div>
              <CardTitle>Progress Tracking</CardTitle>
              <CardDescription>
                Monitor your learning progress and identify areas for improvement
              </CardDescription>
            </CardHeader>
          </Card>
          
          <Card className="border-0 shadow-lg">
            <CardHeader>
              <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center mb-4">
                <Target className="w-6 h-6 text-red-600" />
              </div>
              <CardTitle>Adaptive Learning</CardTitle>
              <CardDescription>
                Questions adapt to your performance for optimal learning outcomes
              </CardDescription>
            </CardHeader>
          </Card>
          
          <Card className="border-0 shadow-lg">
            <CardHeader>
              <div className="w-12 h-12 bg-indigo-100 rounded-lg flex items-center justify-center mb-4">
                <BookOpen className="w-6 h-6 text-indigo-600" />
              </div>
              <CardTitle>Study Analytics</CardTitle>
              <CardDescription>
                Detailed performance analytics to guide your study strategy
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
        
        {/* How it Works */}
        <div className="text-center mb-16">
          <h2 className="text-3xl font-bold text-gray-900 mb-8">How It Works</h2>
          <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-xl font-bold">
                1
              </div>
              <h3 className="text-lg font-semibold mb-2">Upload Documents</h3>
              <p className="text-gray-600">
                Upload your study materials, notes, or textbook chapters
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-xl font-bold">
                2
              </div>
              <h3 className="text-lg font-semibold mb-2">AI Creates Exams</h3>
              <p className="text-gray-600">
                Our AI analyzes your content and generates personalized questions
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-xl font-bold">
                3
              </div>
              <h3 className="text-lg font-semibold mb-2">Learn & Improve</h3>
              <p className="text-gray-600">
                Take exams, get instant feedback, and track your progress
              </p>
            </div>
          </div>
        </div>
        
        {/* Final CTA */}
        <div className="text-center">
          <Card className="max-w-2xl mx-auto border-0 shadow-lg bg-blue-600 text-white">
            <CardContent className="p-8">
              <h2 className="text-2xl font-bold mb-4">Ready to Start Learning?</h2>
              <p className="text-blue-100 mb-6">
                Join thousands of students using AI to enhance their study experience
              </p>
              <Button asChild size="lg" variant="secondary">
                <Link href="/register">
                  Get Started Free
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
