// A short three-beep alert sound
export function playAlarm() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const t0 = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      for (const [k, f] of [[0, 880], [1, 660]] as const) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "square";
        o.frequency.value = f;
        const start = t0 + i * 0.5 + k * 0.16;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
        o.connect(g).connect(ctx.destination);
        o.start(start);
        o.stop(start + 0.16);
      }
    }
    setTimeout(() => void ctx.close(), 2000);
  } catch {
    /* no audio on this device */
  }
}
