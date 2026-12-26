import { BANDAS, type AjusteEq } from './presets';

export const dB = (v: number) => 10 ** (v / 20);
// No Web Audio, o Q dos filtros passa-alta/baixa é em dB: -3,01 dB = Butterworth.
const Q_BUTTERWORTH = -3.0103;

function filtro(ctx: BaseAudioContext, type: BiquadFilterType, freq: number): BiquadFilterNode {
  return new BiquadFilterNode(ctx, { type, frequency: freq, Q: Q_BUTTERWORTH });
}

/** Dois filtros em série (24 dB/oitava, Linkwitz-Riley). */
function duplo(ctx: BaseAudioContext, type: 'lowpass' | 'highpass', freq: number) {
  const a = filtro(ctx, type, freq);
  const b = filtro(ctx, type, freq);
  a.connect(b);
  return { entra: a, sai: b, nos: [a, b] };
}

/** EQ de 31 bandas + filtros gerais + 3 vias. */
export class Processador {
  readonly entrada: GainNode;
  readonly saida: GainNode;
  private bandas: BiquadFilterNode[];
  private sub: ReturnType<typeof duplo>;
  private pb: ReturnType<typeof duplo>;
  private corte1: BiquadFilterNode[] = [];
  private corte2: BiquadFilterNode[] = [];
  private ganhos: { grave: GainNode; medio: GainNode; corneta: GainNode };
  private somaNormal: GainNode;
  private somaDividida: GainNode;

  constructor(private ctx: BaseAudioContext) {
    this.entrada = new GainNode(ctx);
    this.saida = new GainNode(ctx);
    this.bandas = BANDAS.map((f) => new BiquadFilterNode(ctx, { type: 'peaking', frequency: Math.min(f, ctx.sampleRate / 2 - 100), Q: 4.3 }));
    let fim: AudioNode = this.entrada;
    for (const b of this.bandas) fim = fim.connect(b);

    this.sub = duplo(ctx, 'highpass', 30);
    this.pb = duplo(ctx, 'lowpass', 20000);
    fim.connect(this.sub.entra);
    this.sub.sai.connect(this.pb.entra);
    const pre = this.pb.sai;

    const par = (tipo: 'lowpass' | 'highpass', lista: BiquadFilterNode[]) => {
      const d = duplo(ctx, tipo, 1000);
      lista.push(...d.nos);
      return d;
    };
    const lp1 = par('lowpass', this.corte1);
    const hp1 = par('highpass', this.corte1);
    // o grave passa por um "passa-tudo" no corte 2 para as três vias somarem planas
    const apL = par('lowpass', this.corte2);
    const apH = par('highpass', this.corte2);
    const lp2 = par('lowpass', this.corte2);
    const hp2 = par('highpass', this.corte2);

    const grave = new GainNode(ctx);
    const medio = new GainNode(ctx);
    const corneta = new GainNode(ctx);
    this.ganhos = { grave, medio, corneta };

    pre.connect(lp1.entra);
    lp1.sai.connect(apL.entra);
    lp1.sai.connect(apH.entra);
    apL.sai.connect(grave);
    apH.sai.connect(grave);
    pre.connect(hp1.entra);
    hp1.sai.connect(lp2.entra);
    hp1.sai.connect(hp2.entra);
    lp2.sai.connect(medio);
    hp2.sai.connect(corneta);

    // saída normal (estéreo)
    this.somaNormal = new GainNode(ctx);
    grave.connect(this.somaNormal);
    medio.connect(this.somaNormal);
    corneta.connect(this.somaNormal);
    this.somaNormal.connect(this.saida);

    // saída dividida: L = grave, R = médio + corneta, em mono
    const mono = () => new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' });
    const esquerda = mono();
    const direita = mono();
    grave.connect(esquerda);
    medio.connect(direita);
    corneta.connect(direita);
    const junta = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
    esquerda.connect(junta, 0, 0);
    direita.connect(junta, 0, 1);
    this.somaDividida = new GainNode(ctx, { gain: 0 });
    junta.connect(this.somaDividida);
    this.somaDividida.connect(this.saida);
  }

  aplicar(a: AjusteEq): void {
    const t = this.ctx.currentTime;
    const ir = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.02);
    this.bandas.forEach((b, i) => ir(b.gain, a.bandas[i]));
    this.sub.nos.forEach((n) => ir(n.frequency, a.subsonico));
    this.pb.nos.forEach((n) => ir(n.frequency, Math.min(a.passaBaixa, this.ctx.sampleRate / 2 - 100)));
    this.corte1.forEach((n) => ir(n.frequency, a.corte1));
    this.corte2.forEach((n) => ir(n.frequency, a.corte2));
    ir(this.ganhos.grave.gain, dB(a.grave));
    ir(this.ganhos.medio.gain, dB(a.medio));
    ir(this.ganhos.corneta.gain, dB(a.corneta));
    ir(this.somaNormal.gain, a.modoDividido ? 0 : 1);
    ir(this.somaDividida.gain, a.modoDividido ? 1 : 0);
  }
}
