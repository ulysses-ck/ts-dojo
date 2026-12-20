import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const cardCss = readFileSync(new URL('./ExerciseCard.module.css', import.meta.url), 'utf8')
const globalCss = readFileSync(new URL('../../styles/global.css', import.meta.url), 'utf8')

function token(name: string): string {
  const match = globalCss.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6});`))
  if (!match) throw new Error(`Missing CSS variable --${name}.`)
  return match[1]
}

function declarationsFor(selector: string): Record<string, string> {
  const declarations: Record<string, string> = {}

  for (const match of cardCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1].split(',').map((part) => part.trim())
    if (!selectors.includes(selector)) continue

    for (const line of match[2].split(';')) {
      const separator = line.indexOf(':')
      if (separator < 0) continue
      declarations[line.slice(0, separator).trim()] = line.slice(separator + 1).trim()
    }
  }

  return declarations
}

function opacityFor(selector: string): number {
  const value = declarationsFor(selector).opacity
  return value === undefined ? 1 : Number(value)
}

function colorFor(selector: string, fallback: string): string {
  const value = declarationsFor(selector).color
  const variable = value?.match(/^var\(--([a-z0-9-]+)\)$/)
  return token(variable ? variable[1] : fallback)
}

function channel(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const [red, green, blue] = hex
    .replace('#', '')
    .match(/../g)!
    .map((part) => channel(parseInt(part, 16) / 255))
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function blend(foreground: string, background: string, opacity: number): string {
  const foregroundChannels = foreground.replace('#', '').match(/../g)!.map((part) => parseInt(part, 16))
  const backgroundChannels = background.replace('#', '').match(/../g)!.map((part) => parseInt(part, 16))
  return `#${foregroundChannels
    .map((value, index) => Math.round(value * opacity + backgroundChannels[index] * (1 - opacity)))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}

function solvedContrast(selector: string, fallbackColor: string, opacitySelector = selector) {
  const background = token('surface-2')
  const foreground = blend(
    colorFor(selector, fallbackColor),
    background,
    opacityFor(opacitySelector),
  )
  return contrast(foreground, background)
}

describe('solved exercise card contrast', () => {
  it('keeps the solved summary at WCAG AA contrast', () => {
    expect(solvedContrast('.isSolved .summary', 'muted')).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps the solved test count at WCAG AA contrast', () => {
    expect(solvedContrast('.isSolved .tests', 'faint', '.isSolved .footer')).toBeGreaterThanOrEqual(
      4.5,
    )
  })
})
