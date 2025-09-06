import { Metadata } from 'next'
import ContentValidationDashboard from '@/components/admin/ContentValidationDashboard'

export const metadata: Metadata = {
  title: 'Content Quality Management | AnyExam AI',
  description: 'Manage content quality and validation status',
}

export default function ContentQualityPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <ContentValidationDashboard />
    </div>
  )
}