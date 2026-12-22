export const windowMs=10_000
export const percentile = (sorted: readonly number[], p: number) => sorted.length ? sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]! : null
export type Result = { latency: number; ok: boolean; time: number }
export class Measurements {
  generated=0
  completed=0
  failed=0
  retries=0
  timeouts=0
  errors: Record<string,number>={}
  private readonly observations: (Result|undefined)[]=Array.from({length:2048})
  private cursor=0
  record(time: number, latency: number, ok: boolean, reason: string) {
    if(ok) this.completed++
    else { this.failed++; this.errors[reason]=(this.errors[reason]??0)+1 }
    this.observations[this.cursor++%this.observations.length]={time,latency,ok}
  }
  report(time: number, active: number) {
    const recent=this.observations.filter((v):v is Result=>!!v&&v.time>time-windowMs)
    const values=recent.filter(v=>v.ok).map(v=>v.latency).sort((a,b)=>a-b)
    return {generated:this.generated,completed:this.completed,failed:this.failed,inFlight:active,retries:this.retries,timeouts:this.timeouts,
      throughput:time?1000*values.length/Math.min(time,windowMs):0,errorRate:recent.length?1-values.length/recent.length:null,
      average:values.length?values.reduce((a,b)=>a+b,0)/values.length:null,median:percentile(values,.5),p95:percentile(values,.95),p99:percentile(values,.99),
      samples:values.length, errors:{...this.errors}}
  }
}
