import { Network } from './engine.ts'
import { type RequestType, type Topology } from './schema.ts'

type Mission = { id:string; name:string; brief:string; hint:string; outcome:string; rate:number; type:RequestType|'mixed'; minimum:number;
  error:number; latency:number; goal:string; site:'relay'|'vault'|'harbor'; budget?:number; outage?:boolean; surge?:boolean }
export const contracts = [
  {id:'first', name:'First Request', site:'relay',brief:'Restore the weather desk at Alder Relay so it can collect field readings.',hint:'Power a client and server by placing both beside a generator or attaching copper bus cables. Patch their facing copper data sockets, or place a data conduit between them.',outcome:'Stable service restores the relay signal and unlocks routing blueprints.',rate:4,type:'read',minimum:24,error:.05,latency:700,goal:'Complete 24 requests. At most 5% errors and 700 ms p95.'},
  {id:'traffic', name:'Traffic Overload',site:'relay',brief:'Every survey camp checks in at dusk. Raise the relay’s processing capacity.',hint:'Read the compute queue and service time. Raise concurrency, or distribute traffic to two machines.',outcome:'Parallel service reduces queueing until another tier saturates.',rate:20,type:'read',minimum:140,error:.08,latency:650,goal:'Complete 140 requests. At most 8% errors and 650 ms p95.'},
  {id:'balanced',name:'Balanced Kingdom',site:'relay',brief:'Divide incoming survey traffic between two processing crews.',hint:'Patch a balancer to two powered servers. Weighted round robin reads each server’s configured weight.',outcome:'Both crews receive real requests and the data-storage blueprints open.',rate:16,type:'read',minimum:100,error:.06,latency:700,goal:'Complete 100 requests. Route at least 12 to each of two servers. At most 6% errors and 700 ms p95.'},
  {id:'cache',name:'Cache Rescue',site:'vault',brief:'The Lumen archive is repeating the same disk reads. Take pressure off the database.',hint:'Patch Cache → Database and keep the cache ahead of the database. Entry count and TTL matter when keys repeat.',outcome:'The archive serves repeated reads without querying the database each time.',rate:18,type:'read',minimum:110,error:.08,latency:700,goal:'Complete 110 requests. Record 40 cache hits and at least one database read. At most 8% errors and 700 ms p95.'},
  {id:'queue',name:'Queue Crisis',site:'harbor',brief:'Copperwake export orders are piling up on the loading dock.',hint:'Use a queue and two workers. A bigger buffer absorbs bursts. Workers determine how fast jobs leave it.',outcome:'Vanished backlog represents completed export jobs.',rate:14,type:'job',minimum:90,error:.10,latency:1200,goal:'Complete 90 requests and at least 25 jobs each on two workers. At most 10% errors and 1,200 ms p95.'},
  {id:'flash',name:'The Black Friday Incident',site:'harbor',brief:'Keep harbor orders moving through a predictable threefold rush.',hint:'Balance the compute tier and watch the cost of idle capacity. Reserve headroom for the rush.',outcome:'The harbor signal stays steady during the peak.',rate:18,type:'read',minimum:205,error:.08,latency:750,surge:true,budget:580,goal:'Complete 205 requests at a cost of 580 or less. At most 8% errors and 750 ms p95.'},
  {id:'database',name:'Database Down',site:'vault',brief:'Serve reads when the primary archive goes dark halfway through the test.',hint:'Patch the primary database to a backup for replication. Give the same cache or compute tier an alternate route to the backup.',outcome:'The backup can serve replicated versions during the outage. Some recent versions can be missing.',rate:12,type:'read',minimum:64,error:.16,latency:1300,outage:true,goal:'Complete 64 requests, record a replica write and 12 backup reads during the test. At most 16% errors and 1,300 ms p95.'},
  {id:'cascade',name:'Cascading Failure',site:'vault',brief:'A surge is piling work onto a single data tier. Keep the system within its latency objective.',hint:'Measure response time under retry pressure. Cache a hot working set, reduce retry amplification, and avoid using long queues as a substitute for throughput.',outcome:'A protected data path keeps the archive responsive during the rush.',rate:14,type:'read',minimum:165,error:.09,latency:750,surge:true,goal:'Complete 165 requests, including 50 cache hits. At most 9% errors and 750 ms p95.'},
  {id:'budget',name:'Budget Architect',site:'relay',brief:'The settlement can afford a small service. Build against both a cost ceiling and a latency objective.',hint:'A small, well-configured server can be cheaper than a farm. Bus cables, fuel generators and data conduits count in the estimate.',outcome:'The settlement commissions an affordable weather service.',rate:14,type:'read',minimum:95,error:.05,latency:350,budget:210,goal:'Complete 95 requests at a cost of 210 or less. At most 5% errors and 350 ms p95.'},
  {id:'internet',name:'Build Your Own Internet',site:'harbor',brief:'Unite Copperwake’s archive lookups, writes and export orders on one gateway.',hint:'Route reads and writes to compute with a cache and database. Route background jobs into a worker queue.',outcome:'Field reports and completed export jobs share one working gateway.',rate:18,type:'mixed',minimum:115,error:.11,latency:1100,goal:'Complete 115 requests. Observe gateway dispatch, cache hits, database writes and worker completions. At most 11% errors and 1,100 ms p95.'},
] as const satisfies readonly Mission[]
export type ContractId = typeof contracts[number]['id']
export type Contract = typeof contracts[number]
export const contractById = (id:unknown) => contracts.find(contract=>contract.id===id)
export const trialDuration=8000

export class Trial {
  readonly engine: Network
  private graph: Topology
  private outageApplied=false
  private readonly surgeAt:number
  private readonly failureAt:number
  constructor(readonly contract: Mission & {id:ContractId}, readonly seed: number, graph: Topology) {
    this.surgeAt=1800+(seed%9)*50
    this.failureAt=3800+((seed>>>4)%9)*50
    const clients=graph.nodes.filter(node=>node.kind==='client'&&node.powered&&!node.isolated)
    const rate=contract.rate, share=Math.floor(rate/Math.max(1,clients.length))
    const configured=graph.nodes.map(node=>{
      const index=clients.indexOf(node), workload=contract.type==='job'?'background':contract.type==='mixed'?'mixed':contract.outage?'archive':'read heavy'
      return node.kind!=='client'?node:{...node,config:{...node.config,keyspace:contract.id==='cache'||contract.id==='cascade'?8:node.config.keyspace,
        workload, rate:index<0?0:share+Number(index<rate%clients.length)}} as const
    })
    this.graph={...graph,nodes:configured}
    this.engine=new Network(seed,this.graph)
  }
  advance(ms: number) {
    if(this.finished) return
    // Align scripted incidents to exact virtual times, independent of frame or speed.
    const end=Math.min(trialDuration+4500,this.engine.time+ms)
    while(this.engine.time<end&&!this.finished) {
      const now=this.engine.time
      const surgeEnd=this.surgeAt+4000
      if(this.contract.surge) this.engine.surge=now>=this.surgeAt&&now<surgeEnd?3:1
      if(this.contract.outage&&!this.outageApplied&&now>=this.failureAt) {
        this.outageApplied=true
        this.graph={...this.graph,nodes:this.graph.nodes.map(n=>n.kind==='database'?{...n,isolated:true}:n.kind==='client'?{...n,config:{...n.config,workload:'reads'}}:n)}
        this.engine.update(this.graph)
      }
      if(now>=trialDuration) this.engine.generating=false
      const boundary=[this.surgeAt,this.failureAt,surgeEnd,trialDuration].find(t=>t>now)??Infinity
      this.engine.advance(Math.min(end-now,1000,boundary-now))
      // Disable arrivals at the boundary for the next pulse.
      if(this.engine.time>=trialDuration) this.engine.generating=false
    }
  }
  get finished() {return this.engine.time>=trialDuration&&(this.engine.report().inFlight===0||this.engine.time>=trialDuration+4500)}
  score() {
    const r=this.engine.report(), nodes=this.graph.nodes.map(n=>({kind:n.kind,stats:this.engine.inspect(n.id)!}))
    const has=(kind:string, predicate:(stats:NonNullable<ReturnType<Network['inspect']>>)=>boolean)=>nodes.some(n=>n.kind===kind&&predicate(n.stats))
    const count=(kind:string, key:'hits'|'reads'|'replicas')=>nodes.reduce((total,n)=>total+(n.kind===kind?n.stats[key]:0),0)
    const checks: {name:string; passed:boolean}[]=[
      {name:`${this.contract.minimum} completed requests`,passed:r.completed>=this.contract.minimum},
      {name:`At most ${Math.round(this.contract.error*100)}% failed or still pending`,passed:r.generated>0&&(r.failed+r.inFlight)/r.generated<=this.contract.error},
      {name:`p95 up to ${this.contract.latency} ms`,passed:r.p95!==null&&r.p95<=this.contract.latency},
    ]
    const add=(name:string,passed:boolean)=>checks.push({name,passed})
    if(this.contract.budget) add(`Cost up to ${this.contract.budget}`,r.cost<=this.contract.budget)
    switch(this.contract.id) {
      case 'balanced': add('At least 12 dispatches to each of two servers',has('balancer',s=>Object.values(s.dispatch).filter(n=>n>=12).length>=2));break
      case 'cache': add('At least 40 cache hits and a database read',count('cache','hits')>=40&&count('database','reads')>0);break
      case 'queue': add('At least 25 finished jobs on each of two workers',nodes.filter(n=>n.kind==='worker'&&n.stats.completed>=25).length>=2);break
      case 'database': add('At least one replica write and 12 fallback reads',count('backup','replicas')>0&&count('backup','reads')>=12);break
      case 'cascade': add('At least 50 cache hits',count('cache','hits')>=50);break
      case 'internet': add('Gateway forwards traffic, cache hits, database writes and workers finish',has('gateway',s=>Object.keys(s.dispatch).length>=2)&&has('cache',s=>s.hits>0)&&has('database',s=>s.writes>0)&&has('worker',s=>s.completed>0));break
    }
    return {checks,passed:this.finished&&checks.every(c=>c.passed),report:r}
  }
}
