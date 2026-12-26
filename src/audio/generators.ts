/** Ruído rosa (filtro de Paul Kellet), em laço. */
export function ruidoRosa(ctx: BaseAudioContext, segundos = 6): AudioBufferSourceNode {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * segundos, ctx.sampleRate);
  const d = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return new AudioBufferSourceNode(ctx, { buffer, loop: true });
}

/** Sirene de polícia em laço: duas subidas e descidas longas, depois seis curtas e rápidas. */
export function sirenePolicia(ctx: BaseAudioContext): AudioBufferSourceNode {
  const ciclos = [1.8, 1.8, 0.28, 0.28, 0.28, 0.28, 0.28, 0.28];
  const taxa = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, ciclos.reduce((s, c) => s + Math.round(c * taxa), 0), taxa);
  const d = buffer.getChannelData(0);
  let fase = 0;
  let n = 0;
  for (const c of ciclos) {
    const total = Math.round(c * taxa);
    for (let i = 0; i < total; i++) {
      const sobe = (1 - Math.cos((2 * Math.PI * i) / total)) / 2;
      fase += (2 * Math.PI * (650 + 800 * sobe)) / taxa;
      // harmônicos ímpares dão o timbre áspero de corneta de viatura
      d[n++] = (Math.sin(fase) + Math.sin(3 * fase) / 3 + Math.sin(5 * fase) / 5) * 0.8;
    }
  }
  return new AudioBufferSourceNode(ctx, { buffer, loop: true });
}

/** Buzina a ar de carreta: um toque curto e um longo, graves. Devolve a duração em segundos. */
export function buzinaCarreta(ctx: BaseAudioContext, destino: AudioNode): number {
  const t = ctx.currentTime;
  const volume = new GainNode(ctx, { gain: 0 });
  volume.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2200 })).connect(destino);
  const toques = [[0, 0.3], [0.45, 1.5]];
  for (const [ini, dura] of toques) {
    volume.gain.setTargetAtTime(0.16, t + ini, 0.025);
    volume.gain.setTargetAtTime(0, t + ini + dura, 0.05);
    for (const nota of [155, 185, 233, 311]) {
      // cada nota em dobro, um pouco desafinada, para o som "bater" como corneta a ar
      for (const desvio of [-7, 7]) {
        const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: nota, detune: desvio });
        o.frequency.setValueAtTime(nota * 0.92, t + ini);
        o.frequency.exponentialRampToValueAtTime(nota, t + ini + 0.09); // a pressão subindo
        o.connect(volume);
        o.start(t + ini);
        o.stop(t + ini + dura + 0.3);
      }
    }
  }
  return 2.25;
}
