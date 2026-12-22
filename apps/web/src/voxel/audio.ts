import { B } from '../../../../packages/sim/voxel/blocks.ts'
import type { Settings } from './storage.ts'

type Sound = 'step' | 'jump' | 'land' | 'mine' | 'place' | 'pickup' | 'craft' | 'click' | 'power' | 'robot' | 'discover' | 'mission' | 'patch' | 'alert' | 'confirm' | 'impact'
const notes: Record<Sound, number[]> = {
  step:[89],jump:[110,176],land:[83,57],mine:[166,108],place:[111,78],pickup:[388,584],
  craft:[245,335,490],click:[262],power:[104,208,315,421],robot:[188,238],discover:[261,330,392,523],mission:[196,294,392,587,784],patch:[168,260,405],alert:[212,137,106],confirm:[235,362,466],impact:[129,73],
}

export class Soundscape {
  private context: AudioContext | undefined
  private output: GainNode | undefined
  private bed: GainNode | undefined
  private noise: AudioBuffer | undefined
  private wind: BiquadFilterNode | undefined
  private nextNote = 0
  private phrase = 0
  private nextAlarm=0
  unlock() {
    try {
      this.context ??= new AudioContext()
      const ctx = this.context
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
      if (this.output) return
      this.output = ctx.createGain()
      this.output.gain.value = .75
      this.output.connect(ctx.destination)
      this.bed = ctx.createGain()
      this.bed.gain.value = 0
      this.wind = ctx.createBiquadFilter()
      this.wind.type = 'lowpass'
      this.wind.frequency.value = 330
      this.noise = ctx.createBuffer(1,4*ctx.sampleRate,ctx.sampleRate)
      const wave = this.noise.getChannelData(0)
      for (let i=0;i<wave.length;i++) wave[i] = Math.random()*2-1
      const breeze = ctx.createBufferSource()
      breeze.buffer = this.noise
      breeze.loop = true
      breeze.connect(this.wind).connect(this.bed).connect(this.output)
      breeze.start()
    } catch { /* Gameplay remains available without Web Audio. */ }
  }
  private tone(frequency: number, duration: number, gain: number, offset: number, shape: OscillatorType, drift = .95) {
    const ctx = this.context, output = this.output
    if (!ctx || !output || gain <= .0002 || ctx.state !== 'running') return
    const start = ctx.currentTime + offset
    const oscillator = ctx.createOscillator(), envelope = ctx.createGain()
    oscillator.type = shape
    oscillator.frequency.setValueAtTime(frequency,start)
    oscillator.frequency.exponentialRampToValueAtTime(frequency*drift,start+duration*.9)
    envelope.gain.setValueAtTime(.0001,start)
    envelope.gain.exponentialRampToValueAtTime(gain,start+.015)
    envelope.gain.exponentialRampToValueAtTime(.0001,start+duration)
    oscillator.connect(envelope).connect(output)
    oscillator.start(start); oscillator.stop(start+duration+.01)
  }
  play(sound: Sound, s: Settings, surface?: B) {
    const rough = sound === 'step' || sound === 'land' || sound === 'mine' || sound === 'place'
    const material = surface === B.Planks || surface === B.Log || surface === B.Pine ? 1.45 : surface === B.Sand || surface === B.Grass ? .7 : surface === B.Water ? 2.2 : 1
    for (const [i,note] of notes[sound].entries()) this.tone(note*material,rough?.125:.21,(rough?.092:.14)*s.effects,i*.054,rough?'triangle':'sine',rough?.54:.96)
    const ctx=this.context
    if (!rough || !ctx || !this.output || !this.noise || !s.effects || ctx.state !== 'running') return
    const clip=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain()
    clip.buffer=this.noise; filter.type='bandpass'; filter.frequency.value=260*material
    gain.gain.setValueAtTime(.12*s.effects,ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.16)
    clip.connect(filter).connect(gain).connect(this.output)
    clip.start(ctx.currentTime,Math.random()*2,.17)
  }
  machine(s:Settings,running:boolean,overloaded:boolean) {
    if(s.reduced)return
    if(running)this.tone(83,.58,s.environment*.027,0,'triangle',1.05)
    const now=this.context?.currentTime??0
    if(overloaded&&now>=this.nextAlarm) {
      this.nextAlarm=now+4
      this.tone(164,.48,s.effects*.035,0,'triangle',.7)
    }
  }
  ambient(s: Settings,time: number,alive: boolean,coast: boolean,underground: boolean, raining: boolean) {
    const ctx = this.context
    if (!ctx || !this.output || !this.bed || !this.wind || ctx.state!=='running') return
    this.output.gain.setTargetAtTime(s.master,ctx.currentTime,.12)
    this.bed.gain.setTargetAtTime(alive ? s.environment*(raining?.32:coast?.25:underground?.07:.14) : 0,ctx.currentTime,.7)
    this.wind.frequency.setTargetAtTime((underground?126:coast?380:280)+Math.sin(time*.52)*69,ctx.currentTime,.5)
    if (alive && ctx.currentTime>this.nextNote) {
      const phrase = [130.81,164.81,196,174.61,146.83,164.81,196,110]
      const f = phrase[this.phrase++ % phrase.length]!
      for (const [i,interval] of [1,1.5,2,2.5].entries()) this.tone(f*interval,4.5,s.music*.052,i*.24,'sine',1)
      this.nextNote = ctx.currentTime+4.2
    }
  }
}
