'use strict'

// Self-contained runtime executed inside the Piston sandbox. It is concatenated
// after the transpiled user module and prints one JSON result to stdout.
// Keep this file dependency-free: it only sees Node globals.

var RESULT_MARKER = '__TS_DOJO_RESULT__'
var MAX_DEPTH = 5
var MAX_ITEMS = 25
var MAX_STRING = 220

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

function truncate(text, limit) {
  var max = limit || 420
  return text.length > max ? text.slice(0, max) + '…' : text
}

function formatValue(value, depth, seen) {
  return truncate(format(value, depth || 0, seen || new WeakSet()))
}

function format(value, depth, seen) {
  if (typeof value === 'string') {
    return JSON.stringify(value.length > MAX_STRING ? value.slice(0, MAX_STRING) + '…' : value)
  }
  if (typeof value === 'number') return Object.is(value, -0) ? '-0' : String(value)
  if (typeof value === 'bigint') return String(value) + 'n'
  if (typeof value === 'boolean') return String(value)
  if (typeof value === 'undefined') return 'undefined'
  if (typeof value === 'symbol') return value.toString()
  if (typeof value === 'function') return '[Function ' + (value.name || 'anonymous') + ']'

  if (value === null) return 'null'
  if (depth >= MAX_DEPTH) return '…'

  var object = value
  if (seen.has(object)) return '[Circular]'
  seen.add(object)
  var result = formatObject(object, depth, seen)
  seen.delete(object)
  return result
}

function formatObject(object, depth, seen) {
  if (object instanceof Date) return 'Date(' + object.toISOString() + ')'
  if (object instanceof RegExp) return String(object)
  if (object instanceof Error) return object.name + '(' + JSON.stringify(object.message) + ')'

  if (Array.isArray(object)) {
    var items = object.slice(0, MAX_ITEMS).map(function (item) {
      return format(item, depth + 1, seen)
    })
    if (object.length > MAX_ITEMS) items.push('… ' + (object.length - MAX_ITEMS) + ' more')
    return '[' + items.join(', ') + ']'
  }

  if (object instanceof Map) {
    var entries = []
    var entryCount = 0
    object.forEach(function (item, key) {
      if (entryCount >= MAX_ITEMS) return
      entryCount += 1
      entries.push(format(key, depth + 1, seen) + ' => ' + format(item, depth + 1, seen))
    })
    return 'Map { ' + entries.join(', ') + ' }'
  }

  if (object instanceof Set) {
    var values = []
    var valueCount = 0
    object.forEach(function (item) {
      if (valueCount >= MAX_ITEMS) return
      valueCount += 1
      values.push(format(item, depth + 1, seen))
    })
    return 'Set { ' + values.join(', ') + ' }'
  }

  var keys = Object.keys(object)
  if (keys.length === 0) {
    var name = object.constructor && object.constructor.name
    return name && name !== 'Object' ? name + ' {}' : '{}'
  }

  var output = keys.slice(0, MAX_ITEMS).map(function (key) {
    return key + ': ' + format(object[key], depth + 1, seen)
  })
  if (keys.length > MAX_ITEMS) output.push('… ' + (keys.length - MAX_ITEMS) + ' more')
  return '{ ' + output.join(', ') + ' }'
}

function deepEqual(a, b, seen) {
  if (a === b) return true
  if (typeof a === 'number' && typeof b === 'number') {
    return Number.isNaN(a) && Number.isNaN(b)
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false

  var pairs = seen || new WeakMap()
  var pending = pairs.get(a)
  if (pending && pending.has(b)) return true
  if (pending) {
    pending.add(b)
  } else {
    pairs.set(a, new WeakSet([b]))
  }

  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime()
  }
  if (a instanceof RegExp || b instanceof RegExp) {
    return a instanceof RegExp && b instanceof RegExp && String(a) === String(b)
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    for (var index = 0; index < a.length; index += 1) {
      if (!deepEqual(a[index], b[index], pairs)) return false
    }
    return true
  }
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map) || !(b instanceof Map) || a.size !== b.size) return false
    var mapMatch = true
    a.forEach(function (valueA, keyA) {
      if (!mapMatch) return
      var found = false
      b.forEach(function (valueB, keyB) {
        if (!found && deepEqual(keyA, keyB, pairs) && deepEqual(valueA, valueB, pairs)) {
          found = true
        }
      })
      if (!found) mapMatch = false
    })
    return mapMatch
  }
  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set) || !(b instanceof Set) || a.size !== b.size) return false
    var setMatch = true
    a.forEach(function (valueA) {
      if (!setMatch) return
      var found = false
      b.forEach(function (valueB) {
        if (!found && deepEqual(valueA, valueB, pairs)) found = true
      })
      if (!found) setMatch = false
    })
    return setMatch
  }

  var keysA = Object.keys(a)
  var keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  for (var keyIndex = 0; keyIndex < keysA.length; keyIndex += 1) {
    var key = keysA[keyIndex]
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false
    if (!deepEqual(a[key], b[key], pairs)) return false
  }
  return true
}

function formatError(error) {
  if (error instanceof Error) return error.name + ': ' + error.message
  return 'Thrown ' + formatValue(error)
}

function createConsole(logs) {
  function capture() {
    var parts = []
    for (var index = 0; index < arguments.length; index += 1) {
      var arg = arguments[index]
      parts.push(typeof arg === 'string' ? arg : formatValue(arg))
    }
    logs.push(parts.join(' '))
    if (logs.length > 200) logs.shift()
  }
  return { log: capture, info: capture, warn: capture, error: capture, debug: capture }
}

function evaluateCase(test, outcome, durationMs) {
  if (test.throws) {
    if (!outcome.didThrow) {
      return {
        name: test.name,
        status: 'fail',
        durationMs: durationMs,
        received: formatValue(outcome.value),
        message: 'The function was expected to throw an error.',
      }
    }
    var message = formatError(outcome.error)
    if (test.throws === true || message.indexOf(test.throws) !== -1) {
      return { name: test.name, status: 'pass', durationMs: durationMs }
    }
    return {
      name: test.name,
      status: 'fail',
      durationMs: durationMs,
      message: 'The thrown error does not mention "' + test.throws + '". Received: ' + message,
    }
  }

  if (outcome.didThrow) {
    return {
      name: test.name,
      status: 'error',
      durationMs: durationMs,
      message: formatError(outcome.error),
    }
  }

  if (deepEqual(outcome.value, test.expected)) {
    return { name: test.name, status: 'pass', durationMs: durationMs }
  }

  return {
    name: test.name,
    status: 'fail',
    durationMs: durationMs,
    expected: formatValue(test.expected),
    received: formatValue(outcome.value),
    message: 'The returned value does not match the expected one.',
  }
}

async function runCase(solve, test, sandboxConsole, entry) {
  if (test.run) {
    var body = 'var ' + entry + ' = solve;\nreturn (async function () {\n' + test.run + '\n})()'
    var runner = new Function('solve', 'console', body)
    return await runner(solve, sandboxConsole)
  }
  return await solve.apply(null, test.args || [])
}

async function execute(input) {
  var startedAt = now()
  var logs = []
  var sandboxConsole = createConsole(logs)
  var module = { exports: {} }
  var solve

  try {
    var factory = new Function('exports', 'module', 'console', input.code)
    factory(module.exports, module, sandboxConsole)
    solve = module.exports[input.entry]
  } catch (error) {
    return {
      kind: 'worker-error',
      cases: [],
      logs: logs,
      durationMs: now() - startedAt,
      error: 'The code failed while loading: ' + formatError(error),
    }
  }

  if (typeof solve !== 'function') {
    return {
      kind: 'worker-error',
      cases: [],
      logs: logs,
      durationMs: now() - startedAt,
      error: 'Could not find the exported function "' + input.entry + '".',
    }
  }

  var cases = []
  for (var index = 0; index < input.tests.length; index += 1) {
    var test = input.tests[index]
    var caseStartedAt = now()
    var outcome = { value: undefined, didThrow: false, error: undefined }
    try {
      outcome.value = await runCase(solve, test, sandboxConsole, input.entry)
    } catch (error) {
      outcome.didThrow = true
      outcome.error = error
    }
    cases.push(evaluateCase(test, outcome, now() - caseStartedAt))
  }

  return { kind: 'ok', cases: cases, logs: logs, durationMs: now() - startedAt }
}

function writeResult(result) {
  process.stdout.write('\n' + RESULT_MARKER + JSON.stringify(result) + '\n')
}

async function main(input) {
  var startedAt = now()
  try {
    writeResult(await execute(input))
  } catch (error) {
    writeResult({
      kind: 'worker-error',
      cases: [],
      logs: [],
      durationMs: now() - startedAt,
      error: 'The sandbox failed unexpectedly: ' + formatError(error),
    })
  }
}

main(__TS_DOJO_INPUT__).catch(function (error) {
  writeResult({
    kind: 'worker-error',
    cases: [],
    logs: [],
    durationMs: 0,
    error: 'The sandbox failed unexpectedly: ' + formatError(error),
  })
})
