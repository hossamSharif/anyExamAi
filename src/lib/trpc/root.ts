import { router } from './init'
import { userRouter } from './routers/user'
import { documentsRouter } from './routers/documents'
import { examsRouter } from './routers/exams'
import { contentRouter } from './routers/content'
import { attemptsRouter } from './routers/attempts'
import { analyticsRouter } from './routers/analytics'
import { systemRouter } from './routers/system'
import { feedbackRouter } from './routers/feedback'
import { progressRouter } from './routers/progress'

export const appRouter = router({
  user: userRouter,
  documents: documentsRouter,
  exams: examsRouter,
  content: contentRouter,
  attempts: attemptsRouter,
  analytics: analyticsRouter,
  system: systemRouter,
  feedback: feedbackRouter,
  progress: progressRouter,
})

export type AppRouter = typeof appRouter