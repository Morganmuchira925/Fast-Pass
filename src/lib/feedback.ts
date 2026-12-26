/** Audible + haptic confirmation so guards don't have to stare at the screen. */
let ctx: AudioContext | null = null;

function beep(freq: number, ms: number, delayMs = 0) {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(ctx.destination);
    const t = ctx.currentTime + delayMs / 1000;
    osc.start(t);
    osc.stop(t + ms / 1000);
  } catch {
    /* audio is best-effort */
  }
}

export function feedback(kind: "GREEN" | "AMBER" | "RED" | "OK") {
  try {
    if (kind === "GREEN" || kind === "OK") {
      navigator.vibrate?.(80);
      beep(880, 120);
    } else if (kind === "AMBER") {
      navigator.vibrate?.([120, 60, 120]);
      beep(660, 120);
      beep(660, 120, 180);
    } else {
      navigator.vibrate?.([300, 100, 300]);
      beep(200, 300);
      beep(200, 300, 380);
    }
  } catch {
    /* ignore */
  }
}
