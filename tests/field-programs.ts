import { guidedBfs, restoreRoute } from '../packages/curriculum/guided.ts'

const dijkstra = `let w = input(0)
let h = input(1)
let start = input(2)
let goal = input(3)
set start = 1
frontier:
let i = 0
let at = -1
let low = 100000
scan:
if i >= w*h goto picked
let cost = mem(i)
if cost == 0 or mem(64+i) or cost >= low goto advance
let at = i
let low = cost
advance:
let i = i + 1
goto scan
picked:
if at < 0 goto lost
trace visit at
if at == goal goto path
set 64+at = 1
${guidedBfs.slice(guidedBfs.indexOf('let d = 0'),guidedBfs.indexOf('if input(4 + to)'))
  .replaceAll('dequeue','frontier')}
if input(4 + to) == 0 or mem(64+to) goto neighbors
let next = low + input(4+to)
if mem(to) > 0 and mem(to) <= next goto neighbors
set to = next
set 32 + to = at
trace relax to
goto neighbors
${restoreRoute}`

const binary = `let lo = 0
let hi = len - 2
let target = input(0)
scan:
if lo > hi goto absent
let mid = (lo + hi) / 2
trace compare mid
let v = input(mid+1)
if v == target goto found
if v < target goto upper
let hi = mid - 1
goto scan
upper:
let lo = mid + 1
goto scan
found:
return mid
absent:
return -1`
const heap = `let count = 0
insert:
if count == len goto pop
let at = count
let count = count + 1
let v = at
rise:
if at == 0 goto rising_done
let parent = (at-1)/2
let p = mem(parent)
if input(p) > input(v) or (input(p) == input(v) and p < v) goto rising_done
set at = p
let at = parent
goto rise
rising_done:
set at = v
goto insert
pop:
if count == 0 goto done
let item = mem(0)
trace choose item
push item
let count = count - 1
let v = mem(count)
let at = 0
sink:
let child = 2*at + 1
if child >= count goto place
let u = mem(child)
if child+1 >= count goto judge
let r = mem(child+1)
if input(r) < input(u) or (input(r) == input(u) and r > u) goto judge
let child = child + 1
let u = r
judge:
if input(v) > input(u) or (input(v) == input(u) and v < u) goto place
set at = u
let at = child
goto sink
place:
set at = v
goto pop
done:
return len`
const knapsack = `let cap = input(0)
let job = 1
jobs:
if job >= len goto done
let cost = input(job)
let yield = input(job+1)
let c = cap
fit:
if c < cost goto next
let value = mem(c-cost) + yield
if value <= mem(c) goto advance
set c = value
trace update c
advance:
let c = c - 1
goto fit
next:
let job = job + 2
goto jobs
done:
return mem(cap)`

export const corePrograms = {bfs:guidedBfs,dijkstra,binary,heap,knapsack}

export const extendedPrograms = {
  arrays:`let i = 0
let total = 0
sum:
if i >= len goto done
let total = total + input(i)
let i = i + 1
goto sum
done:
return total`,
  strings:`let i = 0
let prev = -1
let run = 0
let best = 0
scan:
if i == len goto done
let glyph = input(i)
if glyph == prev goto keep
let run = 0
keep:
let run = run + 1
let prev = glyph
if run <= best goto next
let best = run
next:
let i = i + 1
goto scan
done:
return best`,
  stack:`let i = 0
let top = 0
let count = 0
scan:
if i == len goto emit_all
let id = input(i)
let i = i + 1
if id < 0 goto close
set top = id
let top = top + 1
set 64 + count = id
let count = count + 1
goto scan
close:
if top == 0 goto invalid
let top = top - 1
if mem(top) != -id goto invalid
goto scan
emit_all:
if top > 0 goto invalid
let i = 0
send:
if i == count goto done
push mem(64+i)
let i = i + 1
goto send
done:
return count
invalid:
return -1`,
  hash:`let i = 1
put:
if i == len goto search
let id = input(i) + 1
let bucket = (id - 1) % 7
probe:
if mem(bucket) == 0 or mem(bucket) == id goto write
let bucket = (bucket + 1) % 64
goto probe
write:
set bucket = id
set 64 + bucket = input(i+1)
let i = i + 2
goto put
search:
let id = input(0) + 1
let bucket = (id - 1) % 7
find:
if mem(bucket) == 0 goto absent
if mem(bucket) == id goto found
let bucket = (bucket + 1) % 64
goto find
found:
return mem(64+bucket)
absent:
return -1`,
  sorting:`let i = 0
insert:
if i == len goto emit_all
let j = i
shift:
if j == 0 goto place
let prev = mem(j-1)
if input(prev) <= input(i) goto place
set j = prev
let j = j - 1
goto shift
place:
set j = i
let i = i + 1
goto insert
emit_all:
let i = 0
send:
if i == len goto done
push mem(i)
let i = i + 1
goto send
done:
return len`,
  dfs:`let n = input(0)
let i = 2
edges:
if i == len goto begin
let a = input(i)
let b = input(i+1)
set 16*a+b = 1
set 16*b+a = 1
let i = i + 2
goto edges
begin:
set 300 = input(1)
let top = 1
let total = 0
pop:
if top == 0 goto done
let top = top - 1
let at = mem(300+top)
if mem(256+at) goto pop
set 256+at = 1
trace visit at
push at
let total = total + 1
let next = n
neighbors:
if next == 0 goto pop
let next = next - 1
if mem(256+next) or mem(16*at+next) == 0 goto neighbors
set 300+top = next
let top = top + 1
goto neighbors
done:
return total`,
  trees:`if len == 1 goto absent
let at = 0
let target = input(0)
find:
if at < 0 goto absent
let offset = 1+3*at
trace visit at
if input(offset) == target goto found
if input(offset) > target goto left
let at = input(offset+2)
goto find
left:
let at = input(offset+1)
goto find
found:
return at
absent:
return -1`,
  greedy:`let last = -1000
let count = 0
choose:
let choice = 10000
let i = 0
scan:
if i == len goto chosen
if input(i) < last or input(i+1) >= choice goto skip
let choice = input(i+1)
skip:
let i = i + 2
goto scan
chosen:
if choice == 10000 goto done
trace choose choice
let last = choice
let count = count + 1
goto choose
done:
return count`,
  backtrack:`let top = 1
let result = 0
set 0 = 1
set 64 = input(0)
pop:
if top == 0 goto done
let top = top - 1
let next = mem(top)
let rest = mem(64+top)
if rest < 0 goto pop
if next == len goto leaf
set top = next + 1
set 64+top = rest
let top = top + 1
set top = next + 1
set 64+top = rest - input(next)
let top = top + 1
goto pop
leaf:
if rest != 0 goto pop
let result = result + 1
trace choose result
goto pop
done:
return result`,
  union:`let n = input(0)
let total = n
let i = 0
init:
if i == n goto start
set i = i
let i = i + 1
goto init
start:
let i = 1
read:
if i == len goto done
let a = input(i)
let b = input(i+1)
let i = i + 2
left:
if mem(a) == a goto right
let a = mem(a)
goto left
right:
if mem(b) == b goto merge
let b = mem(b)
goto right
merge:
if a == b goto read
set a = b
let total = total - 1
trace update total
goto read
done:
return total`,
  topo:`let n = input(0)
let i = 1
edges:
if i == len goto begin
let a = input(i)
let b = input(i+1)
if mem(128+16*a+b) goto skip
set 128+16*a+b = 1
set b = mem(b) + 1
skip:
let i = i + 2
goto edges
begin:
let count = 0
choose:
if count == n goto send
let at = 0
ready:
if at == n goto cycle
if mem(at) == 0 goto accepted
let at = at + 1
goto ready
accepted:
set at = -1
set 64+count = at
trace choose at
let count = count + 1
let i = 0
release:
if i == n goto choose
if mem(128+16*at+i) == 0 goto advance
set i = mem(i) - 1
advance:
let i = i + 1
goto release
send:
let i = 0
next:
if i == n goto done
push mem(64+i)
let i = i + 1
goto next
done:
return n
cycle:
return -1`,
}
