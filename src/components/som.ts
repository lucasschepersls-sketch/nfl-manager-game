/** Som da partida, sintetizado no navegador: torcida, apito, chute e comemoração. Sem arquivos de áudio. */
let ctx: AudioContext | null = null, geral: GainNode | null = null, torcida: GainNode | null = null, ruido: AudioBuffer | null = null;

export function ligarSom() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      geral = ctx.createGain(); geral.gain.value = 0.7; geral.connect(ctx.destination);
      ruido = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const d = ruido.getChannelData(0); let b = 0;
      for (let i = 0; i < d.length; i++) { b = b * 0.96 + (Math.random() * 2 - 1) * 0.04; d[i] = b * 6; }
      // emenda suave do laço, para o fundo não estalar
      const n = Math.floor(ctx.sampleRate * 0.2); for (let i = 0; i < n; i++) { const k = i / n; d[d.length - n + i] = d[d.length - n + i] * (1 - k) + d[i] * k; }
      const src = ctx.createBufferSource(); src.buffer = ruido; src.loop = true; src.loopStart = 0.2;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 0.5;
      torcida = ctx.createGain(); torcida.gain.value = 0;
      src.connect(f).connect(torcida).connect(geral); src.start();
    }
    void ctx.resume();
    torcida!.gain.cancelScheduledValues(ctx.currentTime); torcida!.gain.setTargetAtTime(0.09, ctx.currentTime, 0.6);
  } catch { /* navegador sem áudio */ }
}
export function pausarSom() { if (ctx) void ctx.suspend(); }

export type Som = 'apito' | 'chute' | 'festa' | 'vaia';
export function tocar(s: Som, atraso = 0) {
  if (!ctx || ctx.state !== 'running' || !geral || !torcida) return;
  const t = ctx.currentTime + atraso;
  if (s === 'apito') {
    const g = ctx.createGain(), tr = ctx.createOscillator(), tg = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.setValueAtTime(0.05, t + 0.2); g.gain.linearRampToValueAtTime(0, t + 0.28);
    tr.frequency.value = 32; tg.gain.value = 90; tr.connect(tg);
    for (const f of [2380, 2510]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; tg.connect(o.frequency); o.connect(g); o.start(t); o.stop(t + 0.3); }
    tr.start(t); tr.stop(t + 0.3); g.connect(geral);
  } else if (s === 'chute') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(g).connect(geral); o.start(t); o.stop(t + 0.2);
  } else {
    // a torcida é a da casa: explode nos lances dela e murcha nos do visitante
    const g = torcida.gain; g.cancelScheduledValues(t);
    if (s === 'festa') { g.setTargetAtTime(0.5, t, 0.12); g.setTargetAtTime(0.09, t + 2, 0.9); }
    else { g.setTargetAtTime(0.02, t, 0.15); g.setTargetAtTime(0.09, t + 1.6, 0.8); }
  }
}
