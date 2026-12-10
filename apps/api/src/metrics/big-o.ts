import ts from 'typescript'
import type { ComplexityClass } from '@ts-dojo/shared'

export interface BigOEstimate {
  time: ComplexityClass
  space: ComplexityClass
}

interface TimeComplexity {
  /** Exponent of n. A loop adds one, a nested loop another. */
  exp: number
  /** Whether a logarithmic factor is present (sort, halving loop). */
  log: boolean
  exponential: boolean
  unknown: boolean
}

const CONSTANT: TimeComplexity = {
  exp: 0,
  log: false,
  exponential: false,
  unknown: false,
}

const ITERATION_METHODS = new Set([
  'map',
  'flatMap',
  'filter',
  'reduce',
  'reduceRight',
  'forEach',
  'some',
  'every',
  'find',
  'findIndex',
  'findLast',
  'findLastIndex',
  'from',
])

function unknownTime(): TimeComplexity {
  return { ...CONSTANT, unknown: true }
}

function timesN(time: TimeComplexity): TimeComplexity {
  if (time.unknown || time.exponential) return time
  const exp = time.exp + 1
  return exp > 3 ? unknownTime() : { ...time, exp }
}

function timesLog(time: TimeComplexity): TimeComplexity {
  if (time.unknown || time.exponential) return time
  return { ...time, log: true }
}

function maxTime(a: TimeComplexity, b: TimeComplexity): TimeComplexity {
  if (a.unknown || b.unknown) return unknownTime()
  if (a.exponential || b.exponential) return { ...CONSTANT, exponential: true }
  if (a.exp === b.exp) return { ...CONSTANT, exp: a.exp, log: a.log || b.log }
  return a.exp > b.exp ? a : b
}

function toTimeClass(time: TimeComplexity): ComplexityClass {
  if (time.unknown) return 'unknown'
  if (time.exponential) return 'O(2^n)'
  if (time.exp === 0) return time.log ? 'O(log n)' : 'O(1)'
  if (time.exp === 1) return time.log ? 'O(n log n)' : 'O(n)'
  if (time.exp === 2) return time.log ? 'unknown' : 'O(n^2)'
  if (time.exp === 3) return time.log ? 'unknown' : 'O(n^3)'
  return 'unknown'
}

function isFunctionLike(node: ts.Node): node is ts.FunctionLikeDeclaration {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node)
  )
}

function propertyName(name: ts.PropertyName): string | null {
  if (
    ts.isIdentifier(name) ||
    ts.isStringLiteral(name) ||
    ts.isNumericLiteral(name)
  ) {
    return name.text
  }
  return null
}

function functionName(node: ts.Node): string | null {
  if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) {
    return node.name ? propertyName(node.name) : null
  }

  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    if (ts.isFunctionExpression(node) && node.name) return node.name.text

    const parent = node.parent as ts.Node | undefined
    if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
      return parent.name.text
    }
    if (parent && ts.isPropertyAssignment(parent)) {
      return propertyName(parent.name)
    }
  }

  return null
}

function isSelfCall(node: ts.CallExpression, name: string): boolean {
  if (ts.isIdentifier(node.expression)) {
    return node.expression.text === name
  }
  if (
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.expression.kind === ts.SyntaxKind.ThisKeyword
  ) {
    return node.expression.name.text === name
  }
  return false
}

function isLoopStatement(node: ts.Node): node is ts.IterationStatement {
  return (
    ts.isForStatement(node) ||
    ts.isForOfStatement(node) ||
    ts.isForInStatement(node) ||
    ts.isWhileStatement(node) ||
    ts.isDoStatement(node)
  )
}

function hasIdentifierAndNumericLiteral(node: ts.BinaryExpression): boolean {
  return (
    (ts.isIdentifier(node.left) && ts.isNumericLiteral(node.right)) ||
    (ts.isNumericLiteral(node.left) && ts.isIdentifier(node.right))
  )
}

function isDivideOrMultiplyByConstant(node: ts.Node): boolean {
  let found = false

  function walk(current: ts.Node): void {
    if (found) return
    if (ts.isBinaryExpression(current)) {
      const operator = current.operatorToken.kind
      const multiplicative =
        operator === ts.SyntaxKind.SlashToken ||
        operator === ts.SyntaxKind.AsteriskToken ||
        operator === ts.SyntaxKind.GreaterThanGreaterThanToken ||
        operator === ts.SyntaxKind.LessThanLessThanToken ||
        operator === ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken

      if (multiplicative && hasIdentifierAndNumericLiteral(current)) {
        found = true
        return
      }
    }
    ts.forEachChild(current, walk)
  }

  walk(node)
  return found
}

function hasHalvingUpdate(node: ts.Node): boolean {
  let found = false

  function walk(current: ts.Node): void {
    if (found) return
    if (ts.isBinaryExpression(current)) {
      const operator = current.operatorToken.kind
      const compound =
        operator === ts.SyntaxKind.SlashEqualsToken ||
        operator === ts.SyntaxKind.AsteriskEqualsToken ||
        operator === ts.SyntaxKind.GreaterThanGreaterThanEqualsToken ||
        operator === ts.SyntaxKind.LessThanLessThanEqualsToken

      if (compound) {
        found = true
        return
      }
      if (
        operator === ts.SyntaxKind.EqualsToken &&
        isDivideOrMultiplyByConstant(current.right)
      ) {
        found = true
        return
      }
    }
    ts.forEachChild(current, walk)
  }

  walk(node)
  return found
}

function isLogLoop(node: ts.IterationStatement): boolean {
  if (ts.isForStatement(node)) {
    if (node.initializer && hasHalvingUpdate(node.initializer)) return true
    if (node.condition && hasHalvingUpdate(node.condition)) return true
    if (node.incrementor && hasHalvingUpdate(node.incrementor)) return true
  } else if (ts.isWhileStatement(node) || ts.isDoStatement(node)) {
    if (hasHalvingUpdate(node.expression)) return true
  }
  return hasHalvingUpdate(node.statement)
}

function callMethodName(node: ts.CallExpression): string | null {
  if (!ts.isPropertyAccessExpression(node.expression)) return null

  const name = node.expression.name.text
  if (name === 'from') {
    const target = node.expression.expression
    return ts.isIdentifier(target) && target.text === 'Array' ? 'from' : null
  }

  return name
}

interface RegionResult {
  time: TimeComplexity
  selfCalls: number
  containsLoop: boolean
}

function analyzeRegion(
  root: ts.Node,
  name: string | null,
  initialDepth: number,
): RegionResult {
  let selfCalls = 0
  let containsLoop = false

  function visit(node: ts.Node, depth: number): TimeComplexity {
    if (node !== root && isFunctionLike(node)) return CONSTANT

    if (isLoopStatement(node)) {
      containsLoop = true
      if (depth >= 3) return unknownTime()

      const bodyTime = visit(node.statement, depth + 1)
      return isLogLoop(node) ? timesLog(bodyTime) : timesN(bodyTime)
    }

    if (ts.isCallExpression(node)) {
      if (name && isSelfCall(node, name)) selfCalls += 1

      const method = callMethodName(node)
      if (method === 'sort') {
        if (depth > 0) return unknownTime()
        return timesLog(timesN(CONSTANT))
      }

      if (method && ITERATION_METHODS.has(method)) {
        const callback = node.arguments.find((argument) => isFunctionLike(argument))
        const callbackTime = callback
          ? analyzeRegion(callback, functionName(callback), depth + 1).time
          : CONSTANT
        return timesN(callbackTime)
      }
    }

    let result = CONSTANT
    ts.forEachChild(node, (child) => {
      result = maxTime(result, visit(child, depth))
    })
    return result
  }

  return { time: visit(root, initialDepth), selfCalls, containsLoop }
}

function analyzeFunctionScope(node: ts.Node): TimeComplexity {
  const region = analyzeRegion(node, functionName(node), 0)
  if (region.selfCalls === 0) return region.time
  if (region.containsLoop) return unknownTime()
  if (region.selfCalls >= 2) return { ...CONSTANT, exponential: true }
  return maxTime(region.time, timesN(CONSTANT))
}

function collectFunctions(node: ts.Node, out: ts.Node[]): void {
  if (isFunctionLike(node)) out.push(node)
  ts.forEachChild(node, (child) => collectFunctions(child, out))
}

function containsDynamic(node: ts.Node): boolean {
  if (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === 'eval'
  ) {
    return true
  }
  if (
    ts.isNewExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === 'Function'
  ) {
    return true
  }
  if (ts.isWithStatement(node)) return true

  let found = false
  ts.forEachChild(node, (child) => {
    if (!found && containsDynamic(child)) found = true
  })
  return found
}

function isCollectionConstructor(node: ts.Node): boolean {
  if (!ts.isNewExpression(node) || !ts.isIdentifier(node.expression)) {
    return false
  }
  return ['Map', 'Set', 'WeakMap', 'WeakSet', 'Array'].includes(
    node.expression.text,
  )
}

function estimateSpace(sourceFile: ts.SourceFile): ComplexityClass {
  let hasCollection = false
  let maxDepth = 0

  function visit(node: ts.Node, depth: number): void {
    if (ts.isArrayLiteralExpression(node)) {
      hasCollection = true
      const childDepth = depth + 1
      maxDepth = Math.max(maxDepth, childDepth)
      ts.forEachChild(node, (child) => visit(child, childDepth))
      return
    }

    if (isCollectionConstructor(node)) {
      hasCollection = true
      const childDepth = depth + 1
      maxDepth = Math.max(maxDepth, childDepth)
      ts.forEachChild(node, (child) => visit(child, childDepth))
      return
    }

    if (ts.isCallExpression(node)) {
      const method = callMethodName(node)
      if (method && ITERATION_METHODS.has(method)) hasCollection = true
    }

    ts.forEachChild(node, (child) => visit(child, depth))
  }

  visit(sourceFile, 0)

  const functions: ts.Node[] = []
  collectFunctions(sourceFile, functions)
  const hasRecursion = functions.some(
    (fn) => analyzeRegion(fn, functionName(fn), 0).selfCalls > 0,
  )

  if (maxDepth >= 2) return 'O(n^2)'
  if (hasCollection || hasRecursion) return 'O(n)'
  return 'O(1)'
}

/**
 * Static Big O estimate. It reads the AST only and never executes the code.
 * The result is a heuristic, not a measurement.
 */
export function estimateBigO(sourceFile: ts.SourceFile): BigOEstimate {
  if (containsDynamic(sourceFile)) {
    return { time: 'unknown', space: 'unknown' }
  }

  let time = analyzeRegion(sourceFile, null, 0).time

  const functions: ts.Node[] = []
  collectFunctions(sourceFile, functions)
  for (const fn of functions) {
    time = maxTime(time, analyzeFunctionScope(fn))
  }

  return { time: toTimeClass(time), space: estimateSpace(sourceFile) }
}
