import { useEffect, useRef, useState } from 'react'

export interface FeedbackSound {
  context: AudioContext
  play(volume: number): void
  stop(): void
}

function createClick(): FeedbackSound {
  const context = new AudioContext()
  // One short damped metallic transient, reused for every catch.
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.055), context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) {
    const t = i / context.sampleRate
    const phase = 2 * Math.PI * t
    data[i] =
      (Math.random() - 0.5) * Math.exp(-t * 450) +
      (0.32 * Math.sin(phase * 452) + 0.13 * Math.sin(phase * 1327) + 0.08 * Math.sin(phase * 2300)) *
        Math.exp(-t * 100)
  }
  const gain = context.createGain()
  gain.connect(context.destination)
  let playing: AudioBufferSourceNode | undefined
  return {
    context,
    play(volume: number) {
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

// Even an exposed Vibration API may be denied by the browser or embedding policy.
function vibrate(duration: number) {
  try {
    return navigator.vibrate(duration)
  } catch {
    return false
  }
}

// The sound is created lazily from a user gesture; experiments may supply their own.
export function useFeedback(createSound: () => FeedbackSound = createClick) {
  const audio = useRef<FeedbackSound | null>(null)
  const vibrating = useRef(false)
  const [sound, setSound] = useState(false)
  const [pulse, setPulse] = useState(false)
  const [canPlay, setCanPlay] = useState(typeof AudioContext !== 'undefined')
  const [canPulse, setCanPulse] = useState(typeof navigator.vibrate === 'function')
  const [volume, setVolume] = useState(30)

  function toggleSound(enabled: boolean) {
    setSound(enabled)
    if (!enabled) return audio.current?.stop()
    // Unlock Web Audio only from the user's gesture.
    try {
      audio.current ??= createSound()
      const click = audio.current
      void click.context.resume().catch(() => {
        if (audio.current === click) setCanPlay(false)
      })
    } catch {
      setCanPlay(false)
    }
  }
  function stopPulse() {
    if (vibrating.current) {
      vibrate(0)
      vibrating.current = false
    }
  }
  function togglePulse(enabled: boolean) {
    setPulse(enabled)
    if (!enabled) stopPulse()
  }
  function play() {
    if (sound && canPlay) {
      try {
        audio.current?.play(volume)
      } catch {
        setCanPlay(false)
      }
    }
    if (pulse && canPulse) {
      vibrating.current = vibrate(12)
      if (!vibrating.current) setCanPulse(false)
    }
  }
  function stop() {
    stopPulse()
    audio.current?.stop()
  }
  useEffect(
    () => () => {
      stopPulse()
      void audio.current?.context.close()
      audio.current = null
    },
    [],
  )
  return { canPlay, sound, toggleSound, volume, setVolume, canPulse, pulse, togglePulse, play, stop }
}
