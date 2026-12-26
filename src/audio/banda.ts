import { ESTILOS, VIRADA, notaBaixo, notasAcorde, type Padrao, type Peca, type Timbre } from './estilos';

/** Todos os sons são sintetizados: nada de amostras de terceiros. */
export class Instrumentos {
  private ruido: AudioBuffer;
  readonly bateria: GainNode;
  readonly baixo: GainNode;
  readonly acordes: GainNode;

  constructor(private ctx: BaseAudioContext, destino: AudioNode) {
    this.ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const saida = (gain: number) => {
      const g = new GainNode(ctx, { gain });
      g.connect(destino);
      return g;
    };
    this.bateria = saida(0.8);
    this.baixo = saida(0.7);
    this.acordes = saida(0.6);
  }

  private envelope(destino: AudioNode, t: number, volume: number, dura: number): GainNode {
    const g = new GainNode(this.ctx, { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + dura);
    g.connect(destino);
    return g;
  }

  /** Tom com queda de altura: bumbo, surdo, zabumba, timbal. */
  private tambor(t: number, de: number, ate: number, dura: number, volume: number, tipo: OscillatorType = 'sine') {
    const o = new OscillatorNode(this.ctx, { type: tipo, frequency: de });
    o.frequency.setValueAtTime(de, t);
    o.frequency.exponentialRampToValueAtTime(ate, t + dura * 0.7);
    o.connect(this.envelope(this.bateria, t, volume, dura));
    o.start(t);
    o.stop(t + dura + 0.02);
  }

  private chiado(t: number, tipo: BiquadFilterType, frequencia: number, dura: number, volume: number, q = 1) {
    const s = new AudioBufferSourceNode(this.ctx, { buffer: this.ruido });
    s.connect(new BiquadFilterNode(this.ctx, { type: tipo, frequency: frequencia, Q: q })).connect(this.envelope(this.bateria, t, volume, dura));
    s.start(t, Math.random() * 0.4, dura + 0.02);
  }

  private sino(t: number, frequencias: number[], dura: number, volume: number) {
    const g = this.envelope(this.bateria, t, volume, dura);
    for (const f of frequencias) {
      const o = new OscillatorNode(this.ctx, { type: 'square', frequency: f });
      o.connect(new BiquadFilterNode(this.ctx, { type: 'highpass', frequency: f * 0.9 })).connect(g);
      o.start(t);
      o.stop(t + dura + 0.02);
    }
  }

  percussao(peca: Peca, t: number, marca = 'x') {
    const v = marca === 'X' ? 1 : 0.7;
    const solto = marca === 'o';
    switch (peca) {
      case 'bumbo': return this.tambor(t, 150, 45, 0.28, v);
      case 'zabumba': return this.tambor(t, solto ? 120 : 105, solto ? 70 : 52, solto ? 0.16 : 0.34, v);
      case 'bacalhau': this.chiado(t, 'bandpass', 2600, 0.05, 0.5 * v, 2); return;
      case 'surdo': return this.tambor(t, 95, 62, marca === 'X' ? 0.45 : 0.15, v * 0.95);
      case 'timbal': return this.tambor(t, 330, 210, 0.13, v * 0.6, 'triangle');
      case 'tamborim': this.tambor(t, 700, 520, 0.05, v * 0.3, 'triangle'); return this.chiado(t, 'highpass', 4000, 0.04, v * 0.3);
      case 'caixa': this.tambor(t, 220, 160, 0.09, v * 0.4, 'triangle'); return this.chiado(t, 'highpass', 1500, 0.14, v * 0.55);
      case 'aro': this.tambor(t, 900, 800, 0.03, v * 0.35, 'square'); return;
      case 'palma':
        for (const d of [0, 0.012, 0.024]) this.chiado(t + d, 'bandpass', 1300, 0.09, v * 0.5, 0.8);
        return;
      case 'chimbal': return this.chiado(t, 'highpass', 7500, 0.045, v * 0.35);
      case 'pandeiro': return this.chiado(t, 'bandpass', solto ? 6000 : 8500, solto ? 0.12 : 0.04, v * 0.45, 1.5);
      case 'triangulo': return this.sino(t, [2350, 3420], solto ? 0.22 : 0.05, v * 0.09);
      case 'agogo': return this.sino(t, solto ? [660, 990] : [880, 1320], 0.14, v * 0.1);
      case 'prato': return this.chiado(t, 'highpass', 5000, 1.1, v * 0.4);
    }
  }

  nota(grave: number, t: number, dura: number) {
    const g = this.envelope(this.baixo, t, 0.6, dura);
    const filtro = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 420 });
    filtro.connect(g);
    const serrote = new GainNode(this.ctx, { gain: 0.25 });
    serrote.connect(filtro);
    for (const type of ['sine', 'triangle', 'sawtooth'] as OscillatorType[]) {
      const o = new OscillatorNode(this.ctx, { type, frequency: grave });
      o.connect(type === 'sawtooth' ? serrote : filtro);
      o.start(t);
      o.stop(t + dura + 0.02);
    }
  }

  acorde(timbre: Timbre, notas: number[], t: number, dura: number) {
    const ajuste = {
      sanfona: { ondas: ['sawtooth', 'square'], filtro: 2600, volume: 0.07, oitava: 1, atraso: 0 },
      teclado: { ondas: ['square', 'triangle'], filtro: 3200, volume: 0.075, oitava: 1, atraso: 0 },
      violao: { ondas: ['sawtooth', 'triangle'], filtro: 1900, volume: 0.085, oitava: 1, atraso: 0.014 },
      cavaco: { ondas: ['sawtooth', 'triangle'], filtro: 4200, volume: 0.06, oitava: 2, atraso: 0.007 },
    }[timbre] as { ondas: OscillatorType[]; filtro: number; volume: number; oitava: number; atraso: number };
    const filtro = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: ajuste.filtro });
    filtro.connect(this.acordes);
    notas.forEach((f, i) => {
      const ini = t + i * ajuste.atraso; // palhetada
      const g = this.envelope(filtro, ini, ajuste.volume, dura);
      ajuste.ondas.forEach((type, j) => {
        const o = new OscillatorNode(this.ctx, { type, frequency: f * ajuste.oitava, detune: j ? 7 : -7 });
        o.connect(g);
        o.start(ini);
        o.stop(ini + dura + 0.02);
      });
    });
  }

  /** Toca um passo (0..15) do padrão no instante `t`. */
  passo(p: Padrao, i: number, t: number, duracaoPasso: number, timbre: Timbre, tom: number, menor: boolean) {
    for (const [peca, linha] of Object.entries(p)) {
      const marca = linha[i];
      if (peca === 'baixo' || peca === 'acorde' || !marca || marca === '.') continue;
      this.percussao(peca as Peca, t, marca);
    }
    if (p.baixo[i] !== '.') this.nota(notaBaixo(tom, menor, p.baixo[i]), t, duracaoPasso * 1.8);
    const a = p.acorde[i];
    if (a !== '.') this.acorde(timbre, notasAcorde(tom, menor), t, a === 'X' ? duracaoPasso * 7 : duracaoPasso * 1.4);
  }
}

/** Sequenciador: agenda os passos um pouco antes de tocarem. */
export class Banda {
  estilo = 'Forró';
  variacao: 'A' | 'B' = 'A';
  bpm = ESTILOS['Forró'].bpm;
  tom = 0;
  menor = false;
  volumes = { bateria: 0.8, baixo: 0.7, acordes: 0.6 };
  instrumentos?: Instrumentos;
  private relogio = 0;
  private passoAtual = 0;
  private proximo = 0;
  private virada: 'nao' | 'pedida' | 'tocando' = 'nao';
  private aoPasso: (passo: number) => void = () => {};

  get tocando() { return !!this.relogio; }
  aoAndar(fn: (passo: number) => void) { this.aoPasso = fn; }

  preparar(ctx: AudioContext, destino: AudioNode) {
    this.instrumentos ??= new Instrumentos(ctx, destino);
    this.ajustarVolumes();
    return this.instrumentos;
  }

  ajustarVolumes() {
    if (!this.instrumentos) return;
    for (const k of ['bateria', 'baixo', 'acordes'] as const) this.instrumentos[k].gain.value = this.volumes[k];
  }

  iniciar(ctx: AudioContext, destino: AudioNode) {
    if (this.relogio) return;
    const inst = this.preparar(ctx, destino);
    this.passoAtual = 0;
    this.virada = 'nao';
    this.proximo = ctx.currentTime + 0.08;
    const agendar = () => {
      // depois de uma pausa do navegador, recomeça de agora em vez de disparar tudo junto
      if (this.proximo < ctx.currentTime) this.proximo = ctx.currentTime + 0.03;
      while (this.proximo < ctx.currentTime + 0.18) {
        const i = this.passoAtual;
        if (i === 0) this.virada = this.virada === 'pedida' ? 'tocando' : 'nao';
        const e = ESTILOS[this.estilo];
        const dura = 60 / this.bpm / 4;
        const padrao = this.virada === 'tocando' ? VIRADA : e[this.variacao];
        inst.passo(padrao, i, this.proximo, dura, e.timbre, this.tom, this.menor);
        setTimeout(() => this.relogio && this.aoPasso(i), Math.max(0, (this.proximo - ctx.currentTime) * 1000));
        this.proximo += dura;
        this.passoAtual = (i + 1) % 16;
      }
    };
    this.relogio = window.setInterval(agendar, 30);
    agendar();
  }

  parar() {
    clearInterval(this.relogio);
    this.relogio = 0;
    this.virada = 'nao';
    // silencia o que já estava agendado
    if (this.instrumentos) for (const g of [this.instrumentos.bateria, this.instrumentos.baixo, this.instrumentos.acordes]) g.disconnect();
    this.instrumentos = undefined;
    this.aoPasso(-1);
  }

  /** A virada entra no começo do próximo compasso. */
  pedirVirada() { if (this.relogio) this.virada = 'pedida'; }
}

export const banda = new Banda();
