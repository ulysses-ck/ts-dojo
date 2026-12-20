import ts from 'typescript'
import type { MetricLevel, SubmissionMetrics } from '@ts-dojo/shared'
import { estimateBigO } from './big-o'
import type { MetricsProvider } from './types'

/** Sonar-like thresholds for the maximum function score. */
export function levelFor(score: number): MetricLevel {
  if (score <= 5) return 'low'
  if (score <= 15) return 'medium'
  return 'high'
}

interface ScopeNode {
  node: ts.Node
  name: string | null
}

interface ScoredScope extends ScopeNode {
  score: number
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

function isLogicalOperator(kind: ts.SyntaxKind): boolean {
  return (
    kind === ts.SyntaxKind.AmpersandAmpersandToken ||
    kind === ts.SyntaxKind.BarBarToken ||
    kind === ts.SyntaxKind.QuestionQuestionToken
  )
}

function isLogicalBinary(node: ts.Node | undefined): boolean {
  return (
    !!node &&
    ts.isBinaryExpression(node) &&
    isLogicalOperator(node.operatorToken.kind)
  )
}

function isSelfCall(node: ts.CallExpression, name: string): boolean {
  if (ts.isIdentifier(node.expression)) {
    return node.expression.text === name
  }
  if (ts.isPropertyAccessExpression(node.expression)) {
    return node.expression.name.text === name
  }
  return false
}

function isLoopBody(node: ts.Node, child: ts.Node): boolean {
  return (node as ts.IterationStatement).statement === child
}

/**
 * Scores one scope: the top-level file or one function body. Nested functions
 * are collected separately so each scope is scored on its own.
 */
function scoreScope(root: ts.Node, name: string | null): {
  score: number
  children: ScopeNode[]
} {
  let score = 0
  let recursive = false
  const children: ScopeNode[] = []

  function walk(node: ts.Node, depth: number): void {
    if (node !== root && isFunctionLike(node)) {
      children.push({ node, name: functionName(node) })
      return
    }

    if (ts.isIfStatement(node)) {
      score += 1 + depth
      walk(node.expression, depth)
      walk(node.thenStatement, depth + 1)
      if (node.elseStatement) walk(node.elseStatement, depth)
      return
    }

    if (
      ts.isForStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node)
    ) {
      score += 1 + depth
      ts.forEachChild(node, (child) => {
        walk(child, isLoopBody(node, child) ? depth + 1 : depth)
      })
      return
    }

    if (ts.isSwitchStatement(node)) {
      score += 1 + depth
      walk(node.expression, depth)
      walk(node.caseBlock, depth + 1)
      return
    }

    if (ts.isCatchClause(node)) {
      score += 1 + depth
      walk(node.block, depth + 1)
      if (node.variableDeclaration) walk(node.variableDeclaration, depth + 1)
      return
    }

    if (ts.isConditionalExpression(node)) {
      score += 1 + depth
      walk(node.condition, depth)
      walk(node.whenTrue, depth + 1)
      walk(node.whenFalse, depth + 1)
      return
    }

    if (ts.isBinaryExpression(node) && isLogicalOperator(node.operatorToken.kind)) {
      if (!isLogicalBinary(node.parent)) score += 1
      ts.forEachChild(node, (child) => walk(child, depth))
      return
    }

    if (
      (ts.isBreakStatement(node) || ts.isContinueStatement(node)) &&
      node.label
    ) {
      score += 1
      return
    }

    if (ts.isCallExpression(node) && name && isSelfCall(node, name)) {
      recursive = true
    }

    ts.forEachChild(node, (child) => walk(child, depth))
  }

  ts.forEachChild(root, (child) => walk(child, 0))

  return { score: score + (recursive ? 1 : 0), children }
}

function collectScopes(root: ts.Node, name: string | null): ScoredScope[] {
  const scored: ScoredScope[] = []
  const queue: ScopeNode[] = [{ node: root, name }]

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) break

    const { score, children } = scoreScope(current.node, current.name)
    scored.push({ ...current, score })
    queue.push(...children)
  }

  return scored
}

function analyze(code: string): SubmissionMetrics {
  const sourceFile = ts.createSourceFile(
    'submission.ts',
    code,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS,
  )

  const scopes = collectScopes(sourceFile, null)
  const cognitiveComplexity = scopes.reduce(
    (maximum, scope) => Math.max(maximum, scope.score),
    0,
  )
  const estimate = estimateBigO(sourceFile)

  return {
    provider: 'typescript',
    version: 1,
    cognitiveComplexity,
    cognitiveLevel: levelFor(cognitiveComplexity),
    estimatedTime: estimate.time,
    estimatedSpace: estimate.space,
  }
}

export const typescriptMetricsProvider: MetricsProvider = {
  id: 'typescript',
  version: 1,
  analyze,
}
