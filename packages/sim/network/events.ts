type Event = { time: number; sequence: number; run: () => void }
const before = (a: Event,b: Event) => a.time < b.time || a.time===b.time && a.sequence < b.sequence

export class EventQueue {
  private readonly heap: Event[] = []
  private sequence=0
  get size() { return this.heap.length }
  get next() { return this.heap[0]?.time }
  push(time: number, run: () => void) {
    const event={time,sequence:this.sequence++,run}, heap=this.heap
    let i=heap.length
    heap.push(event)
    while(i>0) {
      const parent=(i-1)>>1
      if(!before(event,heap[parent]!)) break
      heap[i]=heap[parent]!; i=parent
    }
    heap[i]=event
  }
  pop() {
    const heap=this.heap, first=heap[0], last=heap.pop()
    if(!first||!last||!heap.length) return first
    let i=0
    while(i*2+1<heap.length) {
      let child=i*2+1
      if(heap[child+1]&&before(heap[child+1]!,heap[child]!)) child++
      if(!before(heap[child]!,last)) break
      heap[i]=heap[child]!; i=child
    }
    heap[i]=last
    return first
  }
}
