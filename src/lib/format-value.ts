const MAX_DEPTH = 5
const MAX_ITEMS = 25
const MAX_STRING = 220

/** Renders any value as readable, bounded text for the UI. */
export function formatValue(value: unknown, depth = 0, seen = new WeakSet<object>()): string {
  return truncate(format(value, depth, seen))
}

function format(value: unknown, depth: number, seen: WeakSet<object>): string {
  switch (typeof value) {
    case 'string':
      return JSON.stringify(value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value)
    case 'number':
      return Object.is(value, -0) ? '-0' : String(value)
    case 'bigint':
      return `${value}n`
    case 'boolean':
      return String(value)
    case 'undefined':
      return 'undefined'
    case 'symbol':
      return value.toString()
    case 'function':
      return `[Function ${value.name || 'anónima'}]`
    default:
      break
  }

  if (value === null) return 'null'
  if (depth >= MAX_DEPTH) return '…'

  const object = value as object

  if (seen.has(object)) return '[Circular]'
  seen.add(object)
  const result = formatObject(object, depth, seen)
  seen.delete(object)
  return result
}

function formatObject(object: object, depth: number, seen: WeakSet<object>): string {
  const value = object as unknown

  if (value instanceof Date) return `Date(${value.toISOString()})`
  if (value instanceof RegExp) return String(value)
  if (value instanceof Error) return `${value.name}(${JSON.stringify(value.message)})`
  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ITEMS).map((item) => format(item, depth + 1, seen))
    if (value.length > MAX_ITEMS) items.push(`… ${value.length - MAX_ITEMS} more`)
    return `[${items.join(', ')}]`
  }
  if (value instanceof Map) {
    const items = [...value.entries()]
      .slice(0, MAX_ITEMS)
      .map(([key, item]) => `${format(key, depth + 1, seen)} => ${format(item, depth + 1, seen)}`)
    return `Map { ${items.join(', ')} }`
  }
  if (value instanceof Set) {
    const items = [...value.values()].slice(0, MAX_ITEMS).map((item) => format(item, depth + 1, seen))
    return `Set { ${items.join(', ')} }`
  }

  const keys = Object.keys(object)
  if (keys.length === 0) {
    const name = object.constructor?.name
    return name && name !== 'Object' ? `${name} {}` : '{}'
  }
  const entries = keys.slice(0, MAX_ITEMS).map((key) => {
    const item = (value as Record<string, unknown>)[key]
    return `${key}: ${format(item, depth + 1, seen)}`
  })
  if (keys.length > MAX_ITEMS) entries.push(`… ${keys.length - MAX_ITEMS} more`)
  return `{ ${entries.join(', ')} }`
}

function truncate(text: string, limit = 420): string {
  return text.length > limit ? `${text.slice(0, limit)}…` : text
}
