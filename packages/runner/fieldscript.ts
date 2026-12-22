// FieldScript 1 has no host objects, calls, dynamic properties, or generated JavaScript.
export const fieldLimits = { source: 8192, lines: 260, steps: 12000, evaluations: 120000, memory: 1024, variables: 64, trace: 384, output: 96, orders: 8 } as const
export const signals = ['visit', 'compare', 'enqueue', 'dequeue', 'relax', 'update', 'choose', 'finish'] as const
export const actions = { follow: 'Follow', gather: 'Gather wood', copper: 'Gather copper', return: 'Return', deliver: 'Deliver', explore: 'Explore', wait: 'Wait', waypoint: 'Waypoint', inspect:'Inspect machine', repair:'Repair machine' } as const
type Action = keyof typeof actions
const targetAction=(action:string)=>action==='waypoint'||action==='inspect'||action==='repair'
type Signal = typeof signals[number]
type Expression = number | string | { op: string; left: Expression; right?: Expression }
type Op = { kind: 'let' | 'set' | 'if' | 'goto' | 'trace' | 'push' | 'return' | 'emit'; name: string; args: Expression[]; line: number; target?: number }
export type Trace = { step: number; line: number; signal: Signal | 'execute' | 'order'; value?: number; action?: Action }
export type Dispatch = { action: Action; point?: [number, number, number] }
export type Run = { answer?: number; output: number[]; orders: Dispatch[]; trace: Trace[]; steps: number; cells: number; scans: number; traceTruncated: boolean; error?: string }

const namePattern = /^[a-z][a-z0-9_]{0,23}$/
const priority = new Map([['or',1],['and',2],['==',3],['!=',3],['<',4],['<=',4],['>',4],['>=',4],['+',5],['-',5],['*',6],['/',6],['%',6]])
const runtimeError = (line: number, message: string): never => { throw new Error(`Line ${line}: ${message}`) }

function expression(source: string): Expression {
  const tokens = source.match(/\d+|[a-z][a-z0-9_]*|==|!=|<=|>=|[^\s]/g) ?? []
  if (tokens.length > 72) throw new Error('expression is too long')
  let cursor = 0
  function parse(minimum: number, depth: number): Expression {
    if (depth > 18) throw new Error('expression is nested too deeply')
    const token = tokens[cursor++]
    let left: Expression
    if (token === '-') left = { op: 'neg', left: parse(7, depth + 1) }
    else if (token === '(' || (token === 'input' || token === 'mem') && tokens[cursor] === '(') {
      if (token !== '(') cursor++
      const inner = parse(1, depth + 1)
      if (tokens[cursor++] !== ')') throw new Error('expected a closing parenthesis')
      left = token === '(' ? inner : { op: token, left: inner }
    } else if (token && /^\d+$/.test(token) && Number(token) <= 2147483647) left = Number(token)
    else if (token && namePattern.test(token)) left = token
    else throw new Error('expected an integer, variable, input(index) or mem(index)')
    for (;;) {
      const op = tokens[cursor] ?? ''
      const rank = priority.get(op) ?? 0
      if (rank < minimum) return left
      cursor++
      left = { op, left, right: parse(rank + 1, depth + 1) }
    }
  }
  const result = parse(1, 0)
  if (cursor !== tokens.length) throw new Error(`unexpected token ${tokens[cursor]}`)
  return result
}

export function compile(source: string, mode: 'mission' | 'robot') {
  if (source.length > fieldLimits.source) throw new Error(`Keep code within ${fieldLimits.source} characters.`)
  const lines = source.split(/\r?\n/)
  if (lines.length > fieldLimits.lines) throw new Error(`Keep code within ${fieldLimits.lines} lines.`)
  const labels = new Map<string, number>(), ops: Op[] = []
  for (const [index, original] of lines.entries()) {
    const line = index + 1, code = original.split('#', 1)[0]!.trim()
    if (!code) continue
    const label = /^([a-z][a-z0-9_]{0,23}):$/.exec(code)?.[1]
    if (label) {
      if (labels.has(label)) runtimeError(line, 'duplicate label')
      labels.set(label,ops.length)
      continue
    }
    const [, kind, body = ''] = /^(\w+)(?:\s+(.*))?$/.exec(code) ?? []
    const [, lhs, rhs] = /^(.+?)\s*=\s*(.+)$/.exec(body) ?? []
    const [, condition, target] = /^(.+?)\s+goto\s+([a-z][a-z0-9_]{0,23})$/.exec(body) ?? []
    const [, tag, payload] = /^(\w+)(?:\s+(.+))?$/.exec(body) ?? []
    let op: Pick<Op,'kind'|'name'|'args'>
    try {
      if (kind === 'let' && lhs && rhs && namePattern.test(lhs.trim())) op = { kind, name: lhs.trim(), args: [expression(rhs)] }
      else if (kind === 'set' && lhs && rhs) op = { kind, name: '', args: [expression(lhs),expression(rhs)] }
      else if (kind === 'if' && condition && target) op = { kind, name: target, args: [expression(condition)] }
      else if (kind === 'goto' && namePattern.test(body)) op = { kind, name: body, args: [] }
      else if (kind === 'trace' && payload && signals.some(x=>x===tag)) op = { kind, name: tag!, args: [expression(payload)] }
      else if (kind === 'return' || kind === 'push' && mode === 'mission') op = { kind, name: '', args: [expression(body)] }
      else if (kind === 'emit' && mode === 'robot' && tag && Object.hasOwn(actions, tag)) {
        const parts = payload?.split(',') ?? []
        if (parts.length !== (targetAction(tag) ? 3 : 0)) throw new Error('use waypoint, inspect or repair with x, y, z, or a command with no arguments')
        op = { kind, name: tag, args: parts.map(expression) }
      } else throw new Error('unknown or malformed instruction')
    } catch (error) { throw new Error(`Line ${line}: ${(error as Error).message}.`) }
    ops.push({ ...op, line })
  }
  for (const op of ops) if (op.kind === 'goto' || op.kind === 'if') {
    const target = labels.get(op.name)
    if (target === undefined) runtimeError(op.line, `unknown label "${op.name}"`)
    op.target = target
  }
  return ops
}

export function execute(program: ReturnType<typeof compile>, input: readonly number[], stepLimit = fieldLimits.steps, record = true): Run {
  const result: Run = { output: [], orders: [], trace: [], steps: 0, cells: 0, scans: 0, traceTruncated: false }
  const variables = new Map<string, number>(), memory = new Int32Array(fieldLimits.memory), touched = new Set<number>(), reads = new Set<number>()
  let pc = 0, line = 1, evaluations = 0
  const bounded = (n: number) => {
    if (!Number.isInteger(n) || n < -2147483648 || n > 2147483647) runtimeError(line, 'integer overflow or division by zero')
    return n
  }
  const address = (n: number, size: number, type: string) => {
    if (!Number.isInteger(n) || n < 0 || n >= size) runtimeError(line, `${type} index ${n} is outside 0–${size-1}`)
    return n
  }
  const event = (signal: Trace['signal'], value?: number, action?: Action) => {
    if (record && result.trace.length < fieldLimits.trace) result.trace.push({ step: result.steps, line, signal, value, action })
    else if (record) result.traceTruncated = true
  }
  function value(node: Expression): number {
    if(++evaluations>fieldLimits.evaluations) runtimeError(line,'expression work limit reached')
    if (typeof node === 'number') return node
    if (typeof node === 'string') {
      if (node === 'len') return input.length
      return variables.get(node) ?? runtimeError(line, `variable "${node}" has no value`)
    }
    const a = value(node.left)
    switch (node.op) {
      case 'input': {
        const at=address(a,input.length,'input')
        if(at>0) reads.add(at)
        return input[at]!
      }
      case 'mem': return memory[address(a,memory.length,'memory')]!
      case 'neg': return bounded(-a)
      case 'and': return a && value(node.right!) ? 1 : 0
      case 'or': return a || value(node.right!) ? 1 : 0
    }
    const b = value(node.right!)
    switch (node.op) {
      case '+': return bounded(a+b)
      case '-': return bounded(a-b)
      case '*': return bounded(a*b)
      case '/': return bounded(Math.trunc(a/b))
      case '%': return bounded(a%b)
      case '==': return Number(a===b)
      case '!=': return Number(a!==b)
      case '<': return Number(a<b)
      case '<=': return Number(a<=b)
      case '>': return Number(a>b)
      case '>=': return Number(a>=b)
      default: throw new Error('unknown expression')
    }
  }
  try {
    while (pc < program.length) {
      const op = program[pc++]!
      line = op.line
      if (result.steps >= Math.min(stepLimit,fieldLimits.steps)) runtimeError(line, `instruction limit reached after ${result.steps} steps`)
      result.steps++
      const [a,b,c] = op.args
      switch (op.kind) {
        case 'let':
          if (op.name === 'len') runtimeError(line,'len is read-only')
          if (!variables.has(op.name) && variables.size >= fieldLimits.variables) runtimeError(line,'variable limit reached')
          variables.set(op.name,value(a!))
          break
        case 'set': {
          const at = address(value(a!),memory.length,'memory')
          memory[at] = value(b!)
          touched.add(at)
          break
        }
        case 'if': if (value(a!)) pc = op.target!; break
        case 'goto': pc = op.target!; break
        case 'trace': event(op.name as Signal,value(a!)); continue
        case 'push':
          if (result.output.length >= fieldLimits.output) runtimeError(line,'output limit reached')
          result.output.push(value(a!))
          break
        case 'return':
          result.answer = value(a!)
          event('finish',result.answer)
          pc = program.length
          continue
        case 'emit': {
          if (result.orders.length >= fieldLimits.orders) runtimeError(line,'order limit reached')
          const action = op.name as Action
          const point: Dispatch['point'] = targetAction(action) ? [value(a!),value(b!),value(c!)] : undefined
          if (point && (Math.abs(point[0]) >= 32000 || point[1]<1 || point[1]>=56 || Math.abs(point[2])>=32000)) runtimeError(line,'waypoint is outside the world')
          result.orders.push({action,point})
          event('order',undefined,action)
          continue
        }
      }
      if (result.trace.length < 48) event('execute')
    }
  } catch (error) { result.error = (error as Error).message }
  result.cells = variables.size + touched.size
  result.scans = reads.size
  return result
}
