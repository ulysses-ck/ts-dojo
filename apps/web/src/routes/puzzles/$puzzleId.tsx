import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { PuzzleWorkspace } from '../../components/PuzzleWorkspace/PuzzleWorkspace'
import { buttonClassName } from '../../components/ui/Button/Button'
import { StatePage } from '../../components/ui/StatePage/StatePage'
import { useI18n } from '../../i18n'
import { ApiRequestError, getPuzzle, listPuzzles } from '../../lib/api'

export const Route = createFileRoute('/puzzles/$puzzleId')({
  loader: async ({ params }) => {
    const puzzle = await getPuzzle(params.puzzleId).catch((error: unknown) => {
      if (error instanceof ApiRequestError && error.status === 404) throw notFound()
      throw error
    })
    const all = await listPuzzles()
    return { puzzle, all }
  },
  component: PuzzleRoute,
  notFoundComponent: PuzzleNotFound,
})

function PuzzleRoute() {
  const { puzzle, all } = Route.useLoaderData()
  return <PuzzleWorkspace key={puzzle.id} puzzle={puzzle} all={all} />
}

function PuzzleNotFound() {
  const { t } = useI18n()

  return (
    <StatePage
      eyebrow="404"
      title={t.puzzles.notFound.title}
      description={t.puzzles.notFound.description}
    >
      <Link to="/puzzles" className={buttonClassName('primary')}>
        {t.puzzles.notFound.back}
      </Link>
    </StatePage>
  )
}
