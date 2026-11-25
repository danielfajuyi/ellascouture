// Optional, tiny feedback sounds (WebAudio, no files). Off by default; toggled in Settings > Appearance.
let ctx
const on = () => { try { return localStorage.getItem('ellas-sound') === '1' } catch { return false } }
export const soundEnabled = on
export const setSound = (v) => { try { localStorage.setItem('ellas-sound', v ? '1' : '0') } catch { /* ignore */ } }
export function chime(kind = 'ok') {
  if (!on()) return
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)()
    const notes = kind === 'win' ? [660, 880, 1175] : kind === 'err' ? [220] : [740]
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.09
      o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.4)
    })
  } catch { /* ignore */ }
}
