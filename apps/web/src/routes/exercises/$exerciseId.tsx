import { createFileRoute, notFound } from '@tanstack/react-router'
import { ExerciseWorkspace } from '../../components/ExerciseWorkspace/ExerciseWorkspace'
import { NotFound } from '../../components/NotFound'
import { ApiRequestError, getExercise, listExercises } from '../../lib/api'
import { getProgress } from '../../lib/progress'

export const Route = createFileRoute('/exercises/$exerciseId')({
  loader: async ({ params }) => {
    const saved = getProgress()[params.exerciseId]
    const challenge = Boolean(saved?.challenge) && !saved?.solved

    const exercise = await getExercise(params.exerciseId, challenge).catch((error: unknown) => {
      if (error instanceof ApiRequestError && error.status === 404) throw notFound()
      throw error
    })
    const all = await listExercises()

    return { exercise, all }
  },
  component: ExerciseRoute,
  notFoundComponent: NotFound,
})

function ExerciseRoute() {
  const { exercise, all } = Route.useLoaderData()
  return <ExerciseWorkspace key={exercise.id} exercise={exercise} all={all} />
}
