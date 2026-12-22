export const kinds = ['client','compute','balancer','database','cache','queue','worker','gateway','monitor','backup'] as const
export type Kind = typeof kinds[number]
export const requestTypes = ['read','write','job'] as const
export type RequestType = typeof requestTypes[number]
export const policies = ['round robin','least connections','weighted round robin'] as const
export const workloads = ['read heavy','mixed','write heavy','background','archive','reads'] as const
export const limits = { nodes: 48, cables: 192, links: 128, rate: 64, inFlight: 384, events: 4096, blueprintBytes: 125_000 } as const
export const hardware: Record<Kind, { name: string; watts: number; cost: number; description: string }> = {
  client: {name:'Client terminal',watts:12,cost:20,description:'Generates a seeded workload and measures complete request round trips.'},
  compute: {name:'Compute server',watts:85,cost:80,description:'Runs a finite number of requests at once. Optional storage links make reads and writes depend on a data tier.'},
  balancer: {name:'Load balancer',watts:24,cost:45,description:'Polls downstream health and splits traffic between compute servers.'},
  database: {name:'Database',watts:125,cost:115,description:'Serves versioned reads and writes. Writes can replicate asynchronously to linked backup nodes.'},
  cache: {name:'Cache',watts:46,cost:55,description:'Keeps recently read keys until their TTL expires or the least recently used entry is evicted.'},
  queue: {name:'Message queue',watts:35,cost:45,description:'Buffers background jobs and hands them to free workers. A full queue rejects new jobs.'},
  worker: {name:'Worker machine',watts:61,cost:65,description:'Consumes jobs from a message queue. A job completes after the worker finishes.'},
  gateway: {name:'API gateway',watts:24,cost:45,description:'Sends reads and writes to compute or a balancer, and background jobs to a message queue.'},
  monitor: {name:'Monitoring station',watts:10,cost:20,description:'Opens the live network report and the local engineering contracts.'},
  backup: {name:'Backup node',watts:63,cost:80,description:'Holds asynchronously replicated versions and serves fallback reads. Writes require a primary.'},
}

export type Config = {
  rate: number; workload: typeof workloads[number]; capacity: number; service: number; backlog: number;
  ttl: number; entries: number; keyspace: number; policy: typeof policies[number]; weight: number;
  timeout: number; retries: number; health: number; replication: number;
}
export const ranges = {
  rate:[0,32],capacity:[1,8],service:[20,2500],backlog:[0,64],ttl:[100,30_000],entries:[1,128],keyspace:[1,256],
  weight:[1,8],timeout:[250,6000],retries:[0,2],health:[100,3000],replication:[50,3000],
} as const
export function defaults(kind: Kind): Config {
  return {rate:kind==='client'?3:0,workload:'read heavy',capacity:kind==='worker'?1:2,
    service:kind==='database'?280:kind==='worker'?420:kind==='cache'?25:kind==='backup'?320:120,
    backlog:kind==='queue'?12:6,ttl:4000,entries:16,keyspace:12,policy:'round robin',weight:1,
    timeout:1600,retries:1,health:500,replication:260}
}
const ports: Record<Kind, readonly Kind[]> = {
  client:['gateway','balancer','compute','cache','database','queue'], gateway:['balancer','compute','queue'], balancer:['compute'],
  compute:['cache','database','backup','queue'], cache:['database','backup'], database:['backup'], queue:['worker'],
  worker:[],monitor:[],backup:[],
}
export const canLink = (from: Kind, to: Kind) => ports[from].includes(to)
export type Node = { id: string; kind: Kind; config: Config; powered: boolean; isolated?: boolean }
export type Link = { from: string; to: string; delay: number; connected: boolean; path?: string }
export type Topology = { nodes: Node[]; links: Link[]; extraCost?: number }
export const linkId = (from: string, to: string) => `${from}>${to}`
export const record = (v:unknown): v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v)
export const integer = (v:unknown,min:number,max:number): v is number => typeof v==='number' && Number.isInteger(v) && v>=min && v<=max
export const invalid = (part:string): never => { throw new Error(`Invalid infrastructure ${part}.`) }
export function readConfig(v: unknown): Config {
  if(!record(v)) return invalid('configuration')
  const workload=workloads.find(x=>x===v.workload), policy=policies.find(x=>x===v.policy)
  if(!workload||!policy) return invalid('workload or routing policy')
  const values={} as Pick<Config,keyof typeof ranges>
  for(const name of Object.keys(ranges) as (keyof typeof ranges)[]) {
    const [lo,hi]=ranges[name], value=v[name]
    if(!integer(value,lo,hi)) return invalid(name)
    values[name]=value
  }
  return {...values,workload,policy}
}

export function validateTopology(graph: Topology) {
  if(graph.nodes.length>limits.nodes||graph.links.length>limits.links) return invalid('size')
  const nodes=new Map<string,Kind>()
  let rate=0
  for(const node of graph.nodes) {
    if(!node.id||nodes.has(node.id)||!kinds.includes(node.kind)) return invalid('node')
    nodes.set(node.id,node.kind)
    readConfig(node.config)
    if(node.kind==='client') rate+=node.config.rate
  }
  if(rate>limits.rate) return invalid('request budget')
  const links=new Set<string>()
  for(const {from,to,delay} of graph.links) {
    const a=nodes.get(from), b=nodes.get(to), id=linkId(from,to)
    if(!a||!b||!canLink(a,b)||!integer(delay,1,2000)||links.has(id)) return invalid('port')
    links.add(id)
  }
}
