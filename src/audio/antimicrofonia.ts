/**
 * Procura um apito de microfonia no espectro (em dB): um pico estreito, muito acima dos vizinhos
 * e sem o 2º harmônico. A voz tem harmônicos, por isso não é confundida.
 */
export function acharMicrofonia(db: Float32Array, hzPorBin: number): number | undefined {
  let pico = 0;
  for (let i = Math.ceil(150 / hzPorBin); i < Math.min(db.length - 2, 8000 / hzPorBin); i++) if (!pico || db[i] > db[pico]) pico = i;
  if (!pico || db[pico] < -45) return;
  let soma = 0;
  let n = 0;
  const largura = Math.max(12, Math.round(pico * 0.12));
  for (let i = Math.max(1, pico - largura); i <= Math.min(db.length - 1, pico + largura); i++) {
    if (Math.abs(i - pico) > 4) { soma += db[i]; n++; }
  }
  if (db[pico] - soma / n < 25) return;
  const dobro = Math.max(...[-2, -1, 0, 1, 2].map((d) => db[2 * pico + d] ?? -140));
  if (db[pico] - dobro < 25) return;
  // ajusta a frequência entre os pontos vizinhos
  const [a, b, c] = [db[pico - 1], db[pico], db[pico + 1]];
  return (pico + (0.5 * (a - c)) / (a - 2 * b + c || 1)) * hzPorBin;
}

const FILTROS = 6;

/** Entrada do microfone → corte de grave → filtros no apito → porta de ruído → saída. */
export class AntiMicrofonia {
  readonly entrada: BiquadFilterNode;
  readonly saida: GainNode;
  private notches: BiquadFilterNode[];
  private medidor: AnalyserNode;
  private espectro: Float32Array<ArrayBuffer>;
  private onda: Float32Array<ArrayBuffer>;
  private cortes: { hz: number; db: number }[] = [];
  private vistos = { hz: 0, vezes: 0 };
  private relogio?: ReturnType<typeof setInterval>;
  private abertaAte = 0;
  ligado = true;
  aoCortar: () => void = () => {};

  constructor(private ctx: AudioContext) {
    this.entrada = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 120 });
    this.notches = Array.from({ length: FILTROS }, () => new BiquadFilterNode(ctx, { type: 'peaking', Q: 20, gain: 0 }));
    this.medidor = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0.5 });
    this.saida = new GainNode(ctx);
    let fim: AudioNode = this.entrada;
    for (const f of this.notches) fim = fim.connect(f);
    fim.connect(this.medidor);
    fim.connect(this.saida);
    this.espectro = new Float32Array(this.medidor.frequencyBinCount);
    this.onda = new Float32Array(this.medidor.fftSize);
  }

  /** Frequências que estão sendo cortadas agora. */
  get frequencias() { return this.cortes.map((c) => Math.round(c.hz)); }

  usar(ligado: boolean) {
    this.ligado = ligado;
    this.entrada.frequency.value = ligado ? 120 : 10;
    if (!ligado) { this.zerar(); this.saida.gain.setTargetAtTime(1, this.ctx.currentTime, 0.02); }
  }

  iniciar() {
    this.parar();
    this.relogio = setInterval(() => this.olhar(), 100);
  }

  parar() {
    clearInterval(this.relogio);
    this.zerar();
  }

  zerar() {
    this.cortes = [];
    this.vistos = { hz: 0, vezes: 0 };
    for (const f of this.notches) f.gain.value = 0;
    this.aoCortar();
  }

  private olhar() {
    if (!this.ligado) return;
    // porta: sem ninguém falando, o microfone baixa 12 dB
    this.medidor.getFloatTimeDomainData(this.onda);
    const rms = Math.sqrt(this.onda.reduce((s, v) => s + v * v, 0) / this.onda.length);
    const agora = this.ctx.currentTime;
    if (rms > 0.008) this.abertaAte = agora + 0.6;
    this.saida.gain.setTargetAtTime(agora < this.abertaAte ? 1 : 0.25, agora, agora < this.abertaAte ? 0.01 : 0.15);

    this.medidor.getFloatFrequencyData(this.espectro);
    const hz = acharMicrofonia(this.espectro, this.ctx.sampleRate / this.medidor.fftSize);
    // só corta se a mesma frequência continuar por meio segundo
    if (!hz) { this.vistos.vezes = 0; return; }
    this.vistos = Math.abs(hz - this.vistos.hz) < this.vistos.hz * 0.01
      ? { hz, vezes: this.vistos.vezes + 1 }
      : { hz, vezes: 1 };
    if (this.vistos.vezes < 5) return;
    this.vistos.vezes = 0;
    let i = this.cortes.findIndex((c) => Math.abs(c.hz - hz) < c.hz * 0.03);
    if (i < 0) {
      i = this.cortes.length < FILTROS ? this.cortes.length : 0; // cheio: reaproveita o primeiro
      this.cortes[i] = { hz, db: 0 };
    }
    const corte = this.cortes[i];
    corte.db = Math.max(-30, corte.db - 12);
    this.notches[i].frequency.value = corte.hz;
    this.notches[i].gain.setTargetAtTime(corte.db, agora, 0.02);
    this.aoCortar();
  }
}
