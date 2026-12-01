/**
 * Structural equality for values returned by exercises.
 *
 * Rules:
 * - `NaN` equals `NaN`, and `0` equals `-0`.
 * - Arrays compare length and items.
 * - Objects compare their own enumerable keys (order does not matter).
 * - Dates compare by timestamp; Map and Set compare by content.
 * - Circular structures are compared by shape, not by depth.
 */
export function deepEqual(
  a: unknown,
  b: unknown,
  seen: WeakMap<object, WeakSet<object>> = new WeakMap(),
): boolean {
  if (a === b) return true
  if (typeof a === 'number' && typeof b === 'number') {
    return Number.isNaN(a) && Number.isNaN(b)
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false
  }

  const pending = seen.get(a)
  if (pending?.has(b)) return true
  if (pending) {
    pending.add(b)
  } else {
    seen.set(a, new WeakSet([b]))
  }

  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime()
  }

  if (a instanceof RegExp || b instanceof RegExp) {
    return a instanceof RegExp && b instanceof RegExp && String(a) === String(b)
  }

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((value, index) => deepEqual(value, b[index], seen))
  }

  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map) || !(b instanceof Map) || a.size !== b.size) return false
    for (const [keyA, valueA] of a) {
      let found = false
      for (const [keyB, valueB] of b) {
        if (deepEqual(keyA, keyB, seen) && deepEqual(valueA, valueB, seen)) {
          found = true
          break
        }
      }
      if (!found) return false
    }
    return true
  }

  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set) || !(b instanceof Set) || a.size !== b.size) return false
    for (const valueA of a) {
      let found = false
      for (const valueB of b) {
        if (deepEqual(valueA, valueB, seen)) {
          found = true
          break
        }
      }
      if (!found) return false
    }
    return true
  }

  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false

  return keysA.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      deepEqual(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
        seen,
      ),
  )
}
