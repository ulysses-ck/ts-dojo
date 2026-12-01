import { describe, expect, it } from 'vitest'
import { executeSolution } from './run-tests'

const code = `
export function suma(a: number, b: number): number {
  return a + b
}
`

describe('executeSolution', () => {
  it('pasa los casos correctos', async () => {
    const result = await executeSolution({
      code,
      entry: 'suma',
      tests: [
        { name: 'suma positivos', args: [2, 3], expected: 5 },
        { name: 'devuelve undefined', args: [1, 2], expected: 3 },
      ],
    })

    expect(result.kind).toBe('ok')
    expect(result.cases.map((test) => test.status)).toEqual(['pass', 'pass'])
  })

  it('marca los valores inesperados como fail', async () => {
    const result = await executeSolution({
      code,
      entry: 'suma',
      tests: [{ name: 'incorrecto', args: [2, 3], expected: 6 }],
    })

    expect(result.cases[0]?.status).toBe('fail')
    expect(result.cases[0]?.received).toBe('5')
    expect(result.cases[0]?.expected).toBe('6')
  })

  it('respeta casos que deben lanzar', async () => {
    const result = await executeSolution({
      code: `export function explota(): void {
  throw new Error('boom: argumento inválido')
}`,
      entry: 'explota',
      tests: [
        { name: 'lanza', args: [], throws: 'boom' },
        { name: 'mensaje incorrecto', args: [], throws: 'otro' },
      ],
    })

    expect(result.cases.map((test) => test.status)).toEqual(['pass', 'fail'])
  })

  it('reporta errores de sintaxis', async () => {
    const result = await executeSolution({
      code: 'export function roto( {',
      entry: 'roto',
      tests: [{ name: 'caso', args: [], expected: 1 }],
    })

    expect(result.kind).toBe('compile-error')
    expect(result.error).toMatch(/Line 1/)
  })

  it('avisa si no encuentra la función exportada', async () => {
    const result = await executeSolution({
      code: 'export const otra = 1',
      entry: 'suma',
      tests: [{ name: 'caso', args: [], expected: 1 }],
    })

    expect(result.kind).toBe('worker-error')
    expect(result.error).toContain('suma')
  })

  it('soporta casos con código propio y async', async () => {
    const result = await executeSolution({
      code: `export async function doble(n: number): Promise<number> {
  return n * 2
}`,
      entry: 'doble',
      tests: [
        {
          name: 'espera promesas',
          run: 'const valor = await doble(21)\nreturn valor',
          expected: 42,
        },
      ],
    })

    expect(result.cases[0]?.status).toBe('pass')
  })

  it('captura console.log del código del usuario', async () => {
    const result = await executeSolution({
      code: `export function grita(): void {
  console.log('hola', { a: 1 })
}`,
      entry: 'grita',
      tests: [{ name: 'ejecuta', args: [] }],
    })

    expect(result.logs).toEqual(['hola { a: 1 }'])
    expect(result.cases[0]?.status).toBe('pass')
  })
})
