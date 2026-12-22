import { compile, execute, type Run } from '../runner/fieldscript.ts'

type Fixture = { name: string; input: number[] }
type Expected = { answer: number; output?: number[] }
type Mission = {
  name: string; topic: string; description: string; contract: string; hint: string; complexity: string; starter: string
  fixtures: Fixture[]; reference: (input: number[]) => Expected; generate: (salt: number) => number[]
  objective: string; reward: string
}
const example = (name: string, ...input: number[]): Fixture => ({name,input})
export const seeded = (seed: number) => () => {
  seed = (Math.imul(seed,1664525)+1013904223) >>> 0
  return seed >>> 16
}

function grid(rows: string[], start: number, end: number) {
  return [rows[0]!.length,rows.length,start,end,...rows.join('').split('').map(Number)]
}
export function neighbors(input: number[], index: number) {
  const w = input[0]!, h = input[1]!, x = index % w
  return [index-w,index+w,x > 0 ? index-1 : -1,x < w-1 ? index+1 : -1]
    .filter(next=>next>=0 && next<w*h && input[next+4]!>0)
}
function routeOracle(input: number[], weighted: boolean): Expected {
  const n = input.length-4, start = input[2]!, end = input[3]!
  // All-pairs relaxation is independent of the BFS / heap algorithms taught here.
  const cost = Array.from({length:n},(_,a)=>Array.from({length:n},(_,b)=>a===b ? 0 : Infinity))
  for(let a=0;a<n;a++) if(input[a+4]) for(const b of neighbors(input,a)) cost[a]![b] = weighted ? input[b+4]! : 1
  for(let k=0;k<n;k++) for(let a=0;a<n;a++) for(let b=0;b<n;b++) {
    cost[a]![b] = Math.min(cost[a]![b]!,cost[a]![k]!+cost[k]![b]!)
  }
  return {answer:Number.isFinite(cost[start]![end]) ? cost[start]![end]! : -1}
}
const gridForge = (salt: number, weighted: boolean) => {
  const roll = seeded(salt), side = 4 + salt%2
  const costs = Array.from({length:side*side},(_,i)=>i%side===0 || i>=side*(side-1) || roll()%4 ? 1+(weighted ? roll()%7 : 0) : 0)
  return [side,side,0,costs.length-1,...costs]
}
const gridRules = 'input(0)=width, input(1)=height, input(2)=start, input(3)=goal. Tile n costs input(4+n), zero is a wall. Move one tile north, south, east or west. Push route tiles from start to goal and return the cost. If unreachable, push nothing and return -1.'
const startRoute = `let w = input(0)
let h = input(1)
let start = input(2)
let goal = input(3)
trace enqueue start
# Build your frontier and remember each tile's parent.
return -1`
export const scanBudget = (input:number[]) => Math.ceil(Math.log2(input.length))
const threshold = (values: number[]): Expected => ({answer:values.slice(1).indexOf(values[0]!)})
const dispatch = (values: number[]): Expected => {
  const output = values.map((_,index)=>index).sort((a,b)=>values[b]!-values[a]!||a-b)
  return {answer:output.length,output}
}
const production = ([capacity,...pairs]: number[]): Expected => {
  let best = 0
  for(let mask=0;mask<2**(pairs.length/2);mask++) {
    let cost=0, yieldUnits=0
    for(let i=0;i<pairs.length/2;i++) if(mask & (1 << i)) {cost+=pairs[i*2]!; yieldUnits+=pairs[i*2+1]!}
    if(cost<=capacity!) best=Math.max(best,yieldUnits)
  }
  return {answer:best}
}
const numberSet = (salt: number, min: number, max: number, length: number) => {
  const roll=seeded(salt)
  return Array.from({length},()=>min+roll()%(max-min+1))
}

export const core = {
  bfs: {
    name:'The Missing Surveyor',topic:'Breadth-first search',
    description:'A survey drone stalled in the Lumen Vault maze. Program the shortest route so it can cross the flooded service floor and release the rescue hatch.',
    contract:gridRules+' Each move costs one.',
    hint:'Use a FIFO queue in scratch memory. Mark a tile when you enqueue it. Store its parent, then walk backward from the goal and emit the reversed chain.',
    complexity:'BFS visits each vertex and edge once, O(V + E) time. The queue, distances and parents need O(V) space.',
    starter:startRoute, fixtures:[
      example('Service floor',...grid(['1110','1011','1111','0011'],0,15)),
      example('Collapsed passage',...grid(['100','000','001'],0,8)),
      example('Already at the hatch',...grid(['11','11'],2,2)),
      example('Connected loop',...grid(['111','111'],1,4)),
    ],
    reference:(input:number[])=>routeOracle(input,false), generate:(salt:number)=>gridForge(salt,false),
    objective:'Repair the rescue hatch with a shortest route.', reward:'Survey coil blueprint and 3 iron.',
  },
  dijkstra: {
    name:'The Salt Run',topic:'Dijkstra’s algorithm',
    description:'The harbor tug is low on power. Route its cells around shallow water and across the cheap service lanes to relight the shore beacon.',
    contract:gridRules+' Pay the cost of entering each tile, excluding the start. Costs are positive on traversable tiles.',
    hint:'Set every tentative cost to a large number. Select the lowest unsettled tile, then relax its neighbors. A longer route can cost less energy.',
    complexity:'Scanning for the next minimum takes O(V² + E) time and O(V) extra space. A binary heap can reduce the time to O((V + E) log V).',
    starter:startRoute.replace('Build your frontier','Track tentative costs'),
    fixtures:[
      example('Salt flats',...grid(['1991','1111','2901','1111'],0,3)),
      example('Equal-energy routes',...grid(['111','111'],0,5)),
      example('Flood isolation',...grid(['10','01'],0,3)),
      example('Same berth',...grid(['11','11'],3,3)),
    ],
    reference:(input:number[])=>routeOracle(input,true), generate:(salt:number)=>gridForge(salt,true),
    objective:'Restore the harbor beacon with the minimum-energy route.', reward:'4 glass and the restored harbor beacon.',
  },
  binary: {
    name:'Signal Under Alder',topic:'Binary search',
    description:'A buried survey relay is interfering with the dock. Scan its ordered calibration readings and tune the exact frequency before the scanner budget runs out.',
    contract:'input(0) is the target frequency. The remaining distinct readings are in ascending order. Return the zero-based position among readings or -1 if absent. The budget is ceil(log₂(len)) distinct readings. Reading the target header is free.',
    hint:'Keep inclusive left and right bounds. Divide their sum by two. Use input(mid + 1) to skip the target header.',
    complexity:'Each scan halves the range. Binary search uses O(log n) time and O(1) extra space.',
    starter:`let target = input(0)
let lo = 0
let hi = len - 2
# While lo <= hi, check the middle reading.
# trace compare mid records where you looked.
return -1`,
    fixtures:[example('Relay sweep',41,4,16,23,41,56,67,90),example('First reading',3,3,9,28),example('Last reading',64,6,32,48,64),
      example('Between frequencies',4,1,3,5),example('Empty sensor',6)],
    reference:threshold,
    generate:(salt:number)=>{
      const readings=Array.from({length:23+salt%8},(_,i)=>3+i*3+salt%17)
      return [readings[salt%readings.length]!,...readings]
    },
    objective:'Link the underground relay. Optional: see if your instruction count beats the linear scan.', reward:'4 bus cables and a lit survey relay.',
  },
  heap: {
    name:'Night Dispatch',topic:'Binary heaps',
    description:'The dock’s repair queue has backed up. Bring emergency work to the front so the factory can clear its jobs in safe order.',
    contract:'Each input slot is a request ID. Its integer value is its priority. Push request IDs in descending priority, breaking ties by smaller ID. Return the number dispatched.',
    hint:'Use a max heap of request IDs. Compare input(id) first, then the ID for ties. The children of slot i are 2*i+1 and 2*i+2. Swap the root with the last active entry to pop it.',
    complexity:'Bottom-up heap construction takes O(n) time. Popping all jobs takes O(n log n) time and the heap uses O(n) space.',
    starter:`let size = len
# Fill scratch slots with request IDs, then heapify.
# Push each popped request ID in dispatch order.
return 0`,
    fixtures:[example('Night shift',3,9,9,2,7,1),example('No calls'),example('One emergency',8),example('Ties and zero',0,0,3,3,1),
      example('Loaded board',9,5,8,5,0,3,4,9,2,6,9,2)],
    reference:dispatch,generate:(salt:number)=>numberSet(salt,0,9,12+salt%8),
    objective:'Clear emergency jobs in priority order.',reward:'5 riveted alloy and a stocked dispatch locker.',
  },
  knapsack: {
    name:'One Battery Left',topic:'0/1 knapsack',
    description:'The Lumen workshop can only burn one battery before morning. Budget energy across machine jobs for the highest production yield.',
    contract:'input(0) is energy. Read (energy cost, yield) pairs from index 1. Each job can run once. Return the highest total yield.',
    hint:'Use mem(c) for the best yield at capacity c. Each job updates capacities from high to low, so a job can never consume its own update.',
    complexity:'At capacity C, the descending-capacity solution uses O(nC) time and O(C) space. The time is pseudo-polynomial in the numeric capacity.',
    starter:`let capacity = input(0)
let job = 1
# For each job, update capacities from capacity down to its cost.
return mem(capacity)`,
    fixtures:[example('Overnight press',9,4,8,5,11,6,13,2,3),example('Flat battery',0,1,8),example('No job fits',2,3,6,4,9),
      example('Only once',9,3,12),example('Tie',4,2,7,2,7,4,14)],
    reference:production,
    generate:(salt:number)=>[10+salt%7,...Array.from({length:5},(_,i)=>[2+(salt+i*3)%8,3+(salt+i*7)%15]).flat()],
    objective:'Start the reserve production line.',reward:'6 coal and a stocked workshop locker.',
  },
} satisfies Record<string,Mission>

export const routeMission = (id: string) => id==='bfs'||id==='dijkstra'
export function fixtures(id: MissionId, seed: number, round: number) {
  const mission: Mission=missions[id]
  const salt=(seed+Math.imul(round,2654435761)) >>> 0
  return round ? [example(`Generated survey ${round}`,...mission.generate(salt)),...mission.fixtures] : mission.fixtures
}
const same = (a: number[],b: number[]) => a.length===b.length && a.every((n,i)=>n===b[i])
function matched(id: MissionId,input:number[],run:Run,expected:Expected) {
  if(run.error || run.answer!==expected.answer) return false
  if(id==='binary' && run.scans>scanBudget(input)) return false
  if(!routeMission(id)) return same(run.output,expected.output??[])
  if(expected.answer<0) return run.output.length===0
  const path=run.output
  if(path[0]!==input[2] || path.at(-1)!==input[3] || new Set(path).size!==path.length) return false
  let cost=0
  for(let i=1;i<path.length;i++) {
    const next=path[i]!
    if(!neighbors(input,path[i-1]!).includes(next)) return false
    cost+=id==='bfs'?1:input[next+4]!
  }
  return cost===expected.answer
}
const ruleBaseline = `let i = 1
scan:
if i >= len goto absent
if input(i) == input(0) goto found
let i = i + 1
goto scan
found:
return i - 1
absent:
return -1`

export function assess(id: MissionId, source: string, seed: number, round: number, selected: number) {
  const program=compile(source,'mission')
  const mission: Mission=missions[id]
  return fixtures(id,seed,round).map((fixture,index)=>{
    const expected=mission.reference(fixture.input)
    const run=execute(program,fixture.input,undefined,index===selected)
    const baseline=id==='binary'?execute(compile(ruleBaseline,'mission'),fixture.input,undefined,false).steps:undefined
    return {...fixture,expected,run,passed:matched(id,fixture.input,run,expected),baseline}
  })
}
export type Assessment = ReturnType<typeof assess>[number]

function lesson(details: Omit<Mission,'starter'|'objective'|'reward'>): Mission {
  return {...details,starter:`# ${details.topic}\n# Read the wiring contract and implement the controller.\nreturn 0`,
    objective:details.description,reward:'2 copper and a live status light at this station.'}
}
const number = (answer:number): Expected => ({answer})
const sequence = (output:number[]): Expected => ({answer:output.length,output})
const readings = (salt:number)=>numberSet(salt,-5,9,6+salt%6)
const edgeRows = (data:number[],start:number) => Array.from({length:(data.length-start)/2},(_,i)=>[data[start+2*i]!,data[start+2*i+1]!] as const)

const extended = {
  arrays:lesson({
    name:'Packing Manifest',topic:'Arrays',
    description:'Calibrate the relay’s stock scale by summing the signed changes to its inventory.',
    contract:'Each slot is a signed cargo change. Return the sum. Empty input returns 0.',
    fixtures:[example('Transfer log',4,-2,4,0),example('Empty crate'),example('All outbound',-2,-3)],
    reference:a=>number(a.reduce((total,n)=>total+n,0)),generate:readings,
    hint:'Walk the input slots from 0 up to len and keep a running total.',complexity:'One pass uses O(n) time and O(1) extra space.',
  }),
  strings:lesson({
    name:'The Weathered Call Sign',topic:'Strings',
    description:'Recalibrate the sign reader by finding the longest uninterrupted run of a single glyph.',
    contract:'One integer per ASCII glyph. Return the longest run of adjacent identical glyphs, or 0 for an empty sign.',
    fixtures:[example('AABBBX',65,65,66,66,66,88),example('Blank sign'),example('ABCD',65,66,67,68),example('SOSSS',83,79,83,83,83)],
    reference:a=>number(a.reduce((state,glyph,i)=>{
      const streak=i>0&&a[i-1]===glyph?state.streak+1:1
      return {streak,max:Math.max(streak,state.max)}
    },{streak:0,max:0}).max),
    generate:s=>numberSet(s,65,68,8+s%13),
    hint:'Keep the current run and the longest run. Detect a reset by comparing neighboring glyphs.',
    complexity:'Scanning ASCII code units uses O(n) time and O(1) extra space.',
  }),
  stack:lesson({
    name:'Interlock and Dispatch',topic:'Stacks and queues',
    description:'Run a service hatch interlock, then dispatch approved permits in arrival order.',
    contract:'A positive ID opens a hatch and adds a permit. Its negative ID closes the most recently opened matching hatch. Return -1 and push nothing for underflow, mismatch or unclosed hatches. For a valid log, push the positive permits in arrival order and return their count.',
    fixtures:[example('Nested permits',1,3,-3,5,-5,-1),example('Underflow',-1,1),example('Wrong hatch',1,2,-1,-2),example('Unclosed',1),example('No requests')],
    reference:a=>{
      const pending:number[]=[], queue:number[]=[]
      for(const n of a) {
        if(n>0) {pending.push(n);queue.push(n)}
        else if(pending.pop()!==-n) return number(-1)
      }
      return pending.length?number(-1):sequence(queue)
    },
    generate:s=>[1,2+s%5,-(2+s%5),-1,9,-9],
    hint:'Store hatch IDs with a stack pointer. Keep permits in a separate region so popping a hatch never changes dispatch order.',
    complexity:'Stack and queue operations take O(n) total time and O(n) space.',
  }),
  hash:lesson({
    name:'Lost and Found',topic:'Hash maps',
    description:'Pair parcels with the destination codes logged by the harbor’s barcode reader.',
    contract:'input(0) is the requested parcel ID, then (ID, destination) pairs follow. Return its most recent destination or -1. IDs are 0–99. IDs with the same remainder after division by 7 must stay distinct.',
    fixtures:[example('Colliding slots',20,6,12,13,23,20,42),example('Later entry wins',9,9,3,16,4,9,7),example('Missing parcel',7,14,3),example('Empty manifest',9)],
    reference:a=>number(new Map(edgeRows(a,1)).get(a[0]!)??-1),
    generate:s=>[93,9,1+s%5,16,4,23,8,93,2+s%12,30,2],
    hint:'Use mem(id) for the bounded alphabet, or use id % 7 as your starting bucket and probe, storing the complete key.',
    complexity:'Direct addressing uses O(n) time and O(U) space for ID range U. Hash probing has expected O(1) lookup with a good distribution and spare capacity.',
  }),
  sorting:lesson({
    name:'Conveyor Shift',topic:'Stable sorting',
    description:'Order the conveyor’s job tickets by duration. Jobs with the same duration must keep their arrival order.',
    contract:'Input values are job durations. Push the zero-based input IDs in ascending duration, then return the count.',
    fixtures:[example('Tied belts',9,2,2,5),example('Already sorted',1,2,3),example('Reverse shift',8,5,2),example('Empty line')],
    reference:a=>sequence(a.map((_,i)=>i).sort((i,j)=>a[i]!-a[j]!||i-j)),generate:readings,
    hint:'Insertion sort can shift an index in memory while its duration is strictly greater. Keeping equals in place preserves stability.',
    complexity:'Insertion sort uses O(n²) time worst case and O(n) space for the index array. Stable merge sort uses O(n log n) time.',
  }),
  dfs:lesson({
    name:'Rooms Behind the Wall',topic:'Depth-first search',
    description:'Map every chamber connected to the vault entrance before the abandoned ventilation fans are restarted.',
    contract:'input(0) is room count, input(1) is entrance ID, then undirected edge pairs follow. Visit each reachable room once in recursive DFS preorder, choosing lower ID neighbors first. Push visited rooms and return their count.',
    fixtures:[example('Collapsed facility',7,0,0,2,0,1,1,4,2,4,2,3,5,6),example('Isolated entrance',3,2,0,1),example('Loop',3,1,0,1,1,2,0,2)],
    reference:a=>{
      const edges=edgeRows(a,2), frontier=[a[1]!], seen=new Set<number>()
      while(frontier.length) {
        const at=frontier.pop()!
        if(seen.has(at)) continue
        seen.add(at)
        const next=edges.flatMap(([x,y])=>x===at?[y]:y===at?[x]:[]).sort((x,y)=>y-x)
        frontier.push(...next)
      }
      return sequence([...seen])
    },
    generate:s=>[7,s%4,0,1,0,2,1,3,2,3,2,4,5,6],
    hint:'Store neighbors in an adjacency table. A stack schedules the next room. Push candidate IDs from highest to lowest.',
    complexity:'DFS uses O(V + E) time with adjacency lists, and O(V) extra traversal space.',
  }),
  trees:lesson({
    name:'Root Archive',topic:'Binary search trees',
    description:'Locate the maintenance record stored in a tree of archive cabinets.',
    contract:'input(0) is the target. Each following triple describes one cabinet (key, left ID, right ID). The root is ID 0. Child -1 is empty. Return the cabinet ID, or -1. Keys are distinct.',
    fixtures:[example('West branch',12,20,1,2,12,-1,-1,25,-1,-1),example('Skewed branch',4,1,-1,1,3,-1,2,4,-1,-1),example('Empty archive',6),
      example('Missing key',10,7,-1,1,14,-1,-1)],
    reference:a=>number(Array.from({length:(a.length-1)/3},(_,i)=>a[1+3*i]).indexOf(a[0])),
    generate:s=>[[4,8,12,99][s%4]!,8,1,2,4,-1,-1,12,-1,-1],
    hint:'Read keys at 1 + 3*id. Use the lower branch for smaller targets. Stop before reading a missing child.',
    complexity:'Search takes O(h) time for tree height h and O(1) extra space iteratively. A skewed tree can have height n.',
  }),
  greedy:lesson({
    name:'Slipway Windows',topic:'Greedy scheduling',
    description:'Schedule as many loading crews as possible on one slipway without overlapping their work.',
    contract:'Read (start, finish) pairs. An interval can start when another finishes. Return the maximum number of nonoverlapping intervals.',
    fixtures:[example('Busy tide',0,8,1,3,3,5,5,7,2,4),example('Equal finishes',1,3,2,3,3,6),example('Empty roster')],
    reference:a=>{
      const intervals=edgeRows(a,0)
      let best=0
      for(let subset=0;subset<2**intervals.length;subset++) {
        const selected=intervals.filter((_,i)=>subset&(1<<i)).sort((x,y)=>x[0]-y[0])
        if(selected.every(([start],i)=>i===0||selected[i-1]![1]<=start)) best=Math.max(best,selected.length)
      }
      return number(best)
    },
    generate:s=>Array.from({length:7},(_,i)=>[(s+i*3)%12,(s+i*3)%12+1+(s+i)%5]).flat(),
    hint:'Choose the earliest finishing interval that fits. This leaves the most time for future crews.',
    complexity:'Sorting finish times then scanning uses O(n log n) time. Space depends on the sorting strategy.',
  }),
  backtrack:lesson({
    name:'Sixth Lock',topic:'Backtracking',
    description:'Fit a set of removable cores into the vault lock. Each distinct matching combination opens a different archive drawer.',
    contract:'input(0) is the required sum. Remaining values are positive core weights. Count subsets that match the sum, using each slot at most once. Equal weights in separate slots are distinct. The empty set counts when target is 0.',
    fixtures:[example('Two solutions',8,3,5,2,6),example('No fit',5,2,4,8),example('Matching twins',2,2,2),example('Empty fit',0)],
    reference:a=>{
      const counts=new Map([[0,1]])
      for(const weight of a.slice(1)) for(const [sum,count] of [...counts]) counts.set(sum+weight,(counts.get(sum+weight)??0)+count)
      return number(counts.get(a[0]!)??0)
    },
    generate:s=>[5+s%13,...numberSet(s,1,8,5+s%3)],
    hint:'Branch on include or skip. Use scratch slots as an explicit stack of (next index, remaining target) and cut off negative remainder branches.',
    complexity:'A depth-first subset search uses O(2ⁿ) time in the worst case and O(n) search stack space.',
  }),
  union:lesson({
    name:'Cold Circuit',topic:'Union Find',
    description:'Find how many independent power islands remain after the workshop reconnects its surviving cables.',
    contract:'input(0) is the node count. Each pair of IDs after it is an undirected cable. Return the number of connected components, including isolated units.',
    fixtures:[example('Three power islands',7,0,1,4,5,2,3,5,6),example('Repeated cable',3,0,1,1,0,0,0),example('Empty network',0),example('Isolated',5)],
    reference:a=>{
      const n=a[0]!, edges=edgeRows(a,1), seen=new Set<number>()
      let islands=0
      for(let i=0;i<n;i++) if(!seen.has(i)) {
        islands++
        const queue=[i]
        seen.add(i)
        for(const node of queue) for(const [x,y] of edges) {
          const next=x===node?y:y===node?x:-1
          if(next!==-1&&!seen.has(next)) {queue.push(next);seen.add(next)}
        }
      }
      return number(islands)
    },
    generate:s=>[7,0,1,0,2,1,2,3,4,5,s%5],
    hint:'Start each component with its own root, find both cable endpoints’ roots and merge only when the roots differ.',
    complexity:'Union by size plus path compression gives near-constant amortized cost per operation and O(V) storage.',
  }),
  topo:lesson({
    name:'Commissioning Order',topic:'Topological sorting',
    description:'Boot the workshop machines in dependency order. The start sequence must hold when a faulty dependency creates a loop.',
    contract:'input(0) is machine count. Following pairs are (prerequisite, dependent). Push IDs in dependency order, choosing the lowest ready ID each time. Return the count. If there is a cycle, push nothing and return -1.',
    fixtures:[example('Cold boot',6,0,2,1,2,2,4,3,4),example('Feedback loop',3,0,1,1,0),example('Empty line',0),example('Isolated machines',3)],
    reference:a=>{
      const edges=edgeRows(a,1), emitted=new Set<number>()
      for(let i=0;i<a[0]!;i++) {
        const next=Array.from({length:a[0]!},(_,id)=>id).find(id=>!emitted.has(id)&&edges.every(([x,y])=>y!==id||emitted.has(x)))
        if(next===undefined) return number(-1)
        emitted.add(next)
      }
      return sequence([...emitted])
    },
    generate:s=>[7,0,1,0,2,1+s%2,4,3,4,4,5],
    hint:'Use indegrees and stage your order in memory. Emit only when every node has been scheduled.',
    complexity:'Kahn’s algorithm uses O(V + E) time with a FIFO queue. A min-heap gives lowest-ID tie-breaking in O(E + V log V).',
  }),
} satisfies Record<string,Mission>

export const missions = {...core,...extended}
export type MissionId = keyof typeof missions
export const missionIds = Object.keys(missions) as MissionId[]
export const isMissionId = (id: unknown): id is MissionId => typeof id==='string'&&Object.hasOwn(missions,id)
