import { useEffect, useMemo, useRef } from 'react'
import type { PuzzleRuntime, PuzzleTraceStep } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import { buildFrames, type PuzzleFrame } from './replay'
import { usePuzzleReplay, type ReplaySpeed } from './use-puzzle-replay'
import styles from './PuzzleBoard.module.css'

interface PuzzleBoardProps {
  runtime: PuzzleRuntime
  trace: PuzzleTraceStep[]
  title: string
}

const SPEEDS: ReplaySpeed[] = [1, 2, 4]
const DIRECTION_ANGLE = {
  east: 0,
  south: Math.PI / 2,
  west: Math.PI,
  north: -Math.PI / 2,
} as const

export function PuzzleBoard({ runtime, trace, title }: PuzzleBoardProps) {
  const { t } = useI18n()
  const frames = useMemo(() => buildFrames(runtime, trace), [runtime, trace])
  const replay = usePuzzleReplay(trace, runtime)
  const frame = replay.frame
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const previousCollected =
    frame.index > 0 ? frames[frame.index - 1].collected.length : 0
  const announcement = frame.blocked
    ? t.puzzles.board.blocked
    : frame.action === 'collect' && frame.collected.length > previousCollected
      ? t.puzzles.board.collected(frame.collected[frame.collected.length - 1])
      : ''

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const draw = () => {
      const width = container.clientWidth
      const height = container.clientHeight
      if (width <= 0 || height <= 0) return

      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`

      const context = canvas.getContext('2d')
      if (!context) return
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      context.clearRect(0, 0, width, height)
      drawBoard(context, width, height, runtime, frames, frame)
    }

    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(container)
    return () => observer.disconnect()
  }, [runtime, frames, frame])

  const ariaLabel = `${title}. ${runtime.world.width} by ${runtime.world.height} grid. ${t.puzzles.board.robot} at (${frame.x}, ${frame.y}) facing ${frame.direction}. ${t.puzzles.board.step(frame.index, replay.total)}.`

  return (
    <section className={styles.board} aria-label={title}>
      <header className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        <span className={styles.step}>
          {t.puzzles.board.step(frame.index, replay.total)}
        </span>
      </header>

      <div ref={containerRef} className={styles.canvasWrap}>
        <canvas ref={canvasRef} className={styles.canvas} role="img" aria-label={ariaLabel} />
        {replay.total === 0 && (
          <p className={styles.empty}>{t.puzzles.board.empty}</p>
        )}
      </div>

      <div className={styles.controls}>
        <button
          type="button"
          className={styles.control}
          onClick={replay.isPlaying ? replay.pause : replay.play}
          disabled={replay.total === 0}
        >
          {replay.isPlaying ? t.puzzles.board.pause : t.puzzles.board.play}
        </button>
        <button
          type="button"
          className={styles.control}
          onClick={replay.restart}
          disabled={replay.total === 0}
        >
          {t.puzzles.board.restart}
        </button>
        <button
          type="button"
          className={styles.control}
          onClick={replay.skipToEnd}
          disabled={replay.total === 0 || frame.index === replay.total}
        >
          {t.puzzles.board.skipToEnd}
        </button>

        <div className={styles.speeds} role="group" aria-label={t.puzzles.board.speed}>
          {SPEEDS.map((speed) => (
            <button
              key={speed}
              type="button"
              className={`${styles.speed}${replay.speed === speed ? ` ${styles.speedActive}` : ''}`}
              aria-pressed={replay.speed === speed}
              onClick={() => replay.setSpeed(speed)}
            >
              {speed}x
            </button>
          ))}
        </div>
      </div>

      <ul className={styles.legend}>
        <li>
          <span className={styles.wallSwatch} aria-hidden="true" />
          {t.puzzles.board.wall}
        </li>
        <li>
          <span className={styles.obstacleSwatch} aria-hidden="true" />
          {t.puzzles.board.obstacle}
        </li>
        <li>
          <span className={styles.goalSwatch} aria-hidden="true" />
          {t.puzzles.board.goal}
        </li>
        <li>
          <span className={styles.objectSwatch} aria-hidden="true" />
          {t.puzzles.board.object}
        </li>
        <li>
          <span className={styles.robotSwatch} aria-hidden="true" />
          {t.puzzles.board.robot}
        </li>
      </ul>

      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </section>
  )
}

function drawBoard(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  runtime: PuzzleRuntime,
  frames: PuzzleFrame[],
  frame: PuzzleFrame,
) {
  const { world } = runtime
  const cell = Math.max(
    8,
    Math.floor(Math.min((width - 32) / world.width, (height - 32) / world.height)),
  )
  const boardWidth = cell * world.width
  const boardHeight = cell * world.height
  const originX = (width - boardWidth) / 2
  const originY = (height - boardHeight) / 2

  const center = (x: number, y: number) => ({
    x: originX + x * cell + cell / 2,
    y: originY + y * cell + cell / 2,
  })

  // Grid.
  context.strokeStyle = '#222b3a'
  context.lineWidth = 1
  for (let x = 0; x <= world.width; x += 1) {
    context.beginPath()
    context.moveTo(originX + x * cell, originY)
    context.lineTo(originX + x * cell, originY + boardHeight)
    context.stroke()
  }
  for (let y = 0; y <= world.height; y += 1) {
    context.beginPath()
    context.moveTo(originX, originY + y * cell)
    context.lineTo(originX + boardWidth, originY + y * cell)
    context.stroke()
  }

  // Trail behind the robot.
  context.fillStyle = 'rgba(126, 231, 135, 0.16)'
  for (let index = 0; index < frame.index; index += 1) {
    const step = frames[index]
    const point = center(step.x, step.y)
    context.beginPath()
    context.arc(point.x, point.y, cell * 0.09, 0, Math.PI * 2)
    context.fill()
  }

  // Walls.
  for (const wall of world.walls) {
    const left = originX + wall.x * cell
    const top = originY + wall.y * cell
    context.fillStyle = '#2b3648'
    context.fillRect(left + 1, top + 1, cell - 2, cell - 2)
    context.strokeStyle = '#313d51'
    context.strokeRect(left + 1.5, top + 1.5, cell - 3, cell - 3)
    context.beginPath()
    context.moveTo(left + 4, top + cell / 2)
    context.lineTo(left + cell - 4, top + cell / 2)
    context.stroke()
  }

  // Obstacles.
  for (const obstacle of world.obstacles) {
    const left = originX + obstacle.x * cell
    const top = originY + obstacle.y * cell
    context.fillStyle = 'rgba(139, 152, 171, 0.12)'
    context.fillRect(left + 2, top + 2, cell - 4, cell - 4)
    context.strokeStyle = '#8b98ab'
    context.setLineDash([4, 3])
    context.strokeRect(left + 2.5, top + 2.5, cell - 5, cell - 5)
    context.setLineDash([])
    context.beginPath()
    context.moveTo(left + 5, top + 5)
    context.lineTo(left + cell - 5, top + cell - 5)
    context.moveTo(left + cell - 5, top + 5)
    context.lineTo(left + 5, top + cell - 5)
    context.stroke()
  }

  // Goal.
  if (world.goal) {
    const point = center(world.goal.x, world.goal.y)
    context.strokeStyle = '#7ee787'
    context.lineWidth = 2
    context.beginPath()
    context.arc(point.x, point.y, cell * 0.26, 0, Math.PI * 2)
    context.stroke()
    context.beginPath()
    context.moveTo(point.x, point.y + cell * 0.24)
    context.lineTo(point.x, point.y - cell * 0.24)
    context.stroke()
    context.fillStyle = '#7ee787'
    context.beginPath()
    context.moveTo(point.x, point.y - cell * 0.24)
    context.lineTo(point.x + cell * 0.2, point.y - cell * 0.14)
    context.lineTo(point.x, point.y - cell * 0.04)
    context.closePath()
    context.fill()
    context.lineWidth = 1
  }

  // Uncollected objects.
  context.font = `${Math.max(8, Math.round(cell * 0.18))}px monospace`
  context.textAlign = 'center'
  for (const object of world.objects) {
    if (frame.collected.includes(object.id)) continue
    const point = center(object.x, object.y)
    const size = cell * 0.16
    context.fillStyle = '#f2cc60'
    context.strokeStyle = '#e3b341'
    context.beginPath()
    context.moveTo(point.x, point.y - size)
    context.lineTo(point.x + size, point.y)
    context.lineTo(point.x, point.y + size)
    context.lineTo(point.x - size, point.y)
    context.closePath()
    context.fill()
    context.stroke()
    context.fillStyle = '#e3b341'
    context.fillText(object.label ?? object.id, point.x, point.y + cell * 0.36)
  }

  // Robot.
  const point = center(frame.x, frame.y)
  context.save()
  context.translate(point.x, point.y)
  context.rotate(DIRECTION_ANGLE[frame.direction])
  context.fillStyle = '#7ee787'
  context.beginPath()
  context.moveTo(cell * 0.28, 0)
  context.lineTo(-cell * 0.18, cell * 0.18)
  context.lineTo(-cell * 0.1, 0)
  context.lineTo(-cell * 0.18, -cell * 0.18)
  context.closePath()
  context.fill()

  if (frame.blocked) {
    context.strokeStyle = '#f85149'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(cell * 0.34, -cell * 0.16)
    context.lineTo(cell * 0.34, cell * 0.16)
    context.stroke()
  }
  context.restore()
}
