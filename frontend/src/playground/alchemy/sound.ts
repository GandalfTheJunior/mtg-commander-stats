import type { FeedbackSound } from '../astrolabe/useFeedback'

/** A soft liquid "bloop": two rising sine bubbles, rendered once and reused. */
export function createBloop(): FeedbackSound {
  const context = new AudioContext()
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil(rate * 0.24), rate)
  const data = buffer.getChannelData(0)
  for (const [start, from, to, level] of [
    [0, 170, 460, 0.5],
    [0.075, 260, 720, 0.28],
  ]) {
    let phase = 0
    for (let i = Math.floor(start * rate); i < data.length; i++) {
      const t = i / rate - start
      phase += (2 * Math.PI * (from + (to - from) * Math.min(1, t / 0.09))) / rate
      data[i] += level * Math.sin(phase) * Math.min(1, t * 400) * Math.exp(-t * 26)
    }
  }
  const gain = context.createGain()
  gain.connect(context.destination)
  let playing: AudioBufferSourceNode | undefined
  return {
    context,
    play(volume) {
      if (context.state !== 'running') return
      gain.gain.value = volume / 100
      playing = context.createBufferSource()
      playing.buffer = buffer
      playing.connect(gain)
      playing.start()
    },
    stop() {
      playing?.stop()
    },
  }
}
