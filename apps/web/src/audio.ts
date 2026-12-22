let audio: AudioContext | undefined
export function play(sound: 'step' | 'place' | 'salvage' | 'power' | 'remove', enabled: boolean) {
  if (!enabled) return
  try {
    audio ??= new AudioContext()
    const ctx = audio
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
    const notes = { step: [88], place: [152, 314], salvage: [330, 494, 660], power: [220, 330, 440, 660], remove: [210, 112] }[sound]
    for (const [index, frequency] of notes.entries()) {
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      const start = ctx.currentTime + index * .058
      oscillator.type = sound === 'step' ? 'triangle' : 'sine'
      oscillator.frequency.setValueAtTime(frequency, start)
      oscillator.frequency.exponentialRampToValueAtTime(frequency * .69, start + .14)
      gain.gain.setValueAtTime(sound === 'step' ? .018 : .089, start)
      gain.gain.exponentialRampToValueAtTime(.001, start + .17)
      oscillator.connect(gain)
      gain.connect(ctx.destination)
      oscillator.start(start)
      oscillator.stop(start + .175)
    }
  } catch { /* Sound is optional on browsers with audio disabled. */ }
}
