// Sonido corto de campana para una notificación nueva (como Kanri): se genera con Web Audio, sin archivos
let context = null

const REPETITIONS = 3
const REPETITION_GAP = 1.1
const STRIKE_GAP = 0.3

const strike = (audio, start, frequency) => {
  const volume = audio.createGain()
  volume.gain.setValueAtTime(0.0001, start)
  volume.gain.exponentialRampToValueAtTime(0.4, start + 0.01)
  volume.gain.exponentialRampToValueAtTime(0.0001, start + 1)
  volume.connect(audio.destination)
  ;[
    [1, 1],
    [2.4, 0.35],
    [3.9, 0.15],
  ].forEach(([ratio, level]) => {
    const oscillator = audio.createOscillator()
    const partial = audio.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency * ratio
    partial.gain.value = level
    oscillator.connect(partial)
    partial.connect(volume)
    oscillator.start(start)
    oscillator.stop(start + 1.1)
  })
}

export const playNotificationSound = () => {
  try {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext
    if (!AudioContext) return

    context ??= new AudioContext()
    if (context.state === 'suspended') context.resume()

    const now = context.currentTime
    for (let repetition = 0; repetition < REPETITIONS; repetition++) {
      const start = now + repetition * REPETITION_GAP
      strike(context, start, 660)
      strike(context, start + STRIKE_GAP, 660)
    }
  } catch {
    // sin sonido si el navegador no lo permite
  }
}
