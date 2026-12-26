import sons from './sons.json';
import { ESTILOS, VIRADA, notaBaixo, notasAcorde, type Padrao, type Peca, type Timbre } from './estilos';

const cache = new Map<string, AudioBuffer>();
let carregando: Promise<void> | undefined;

/** Baixa e decodifica as gravações uma única vez. */
export function carregarSons(ctx: BaseAudioContext): Promise<void> {
  const nomes = [...Object.values(sons.percussao).flatMap((p) => p.arquivos), ...Object.values(sons.notas).flatMap((n) => n.map(([nome]) => nome as string))];
  carregando ??= Promise.all(nomes.map(async (nome) => {
    const r = await fetch(`${import.meta.env.BASE_URL}sons/${nome}.m4a`);
    if (!r.ok) throw new Error('som não encontrado: ' + nome);
    const b = await ctx.decodeAudioData(await r.arrayBuffer());
    // tira o silêncio que a compactação coloca no começo, para a batida sair no tempo
    const d = b.getChannelData(0);
    const ini = Math.max(0, d.findIndex((v) => Math.abs(v) > 0.02) - 30);
    const corte = ctx.createBuffer(1, b.length - ini, b.sampleRate);
    corte.copyToChannel(d.subarray(ini), 0);
    cache.set(nome, corte);
  })).then(() => {}, (e) => { carregando = undefined; throw e; });
  return carregando;
}

const NOME_DA_PECA: Partial<Record<Peca, (marca: string) => keyof typeof sons.percussao>> = {
  zabumba: (m) => (m === 'o' ? 'zabumbaAbafada' : 'zabumba'),
  triangulo: (m) => (m === 'o' ? 'trianguloAberto' : 'triangulo'),
  agogo: (m) => (m === 'o' ? 'agogoBaixo' : 'agogoAlto'),
};

export class Instrumentos {
  readonly bateria: GainNode;
  readonly baixo: GainNode;
  readonly acordes: GainNode;
  private vez = 0;

  constructor(private ctx: BaseAudioContext, destino: AudioNode) {
    const saida = (gain: number) => {
      const g = new GainNode(ctx, { gain });
      g.connect(destino);
      return g;
    };
    this.bateria = saida(0.8);
    this.baixo = saida(0.7);
    this.acordes = saida(0.6);
  }

  private soar(nome: string, destino: AudioNode, t: number, volume: number, velocidade = 1, dura?: number) {
    const buffer = cache.get(nome);
    if (!buffer) return;
    const fonte = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: velocidade });
    const g = new GainNode(this.ctx, { gain: volume });
    fonte.connect(g).connect(destino);
    fonte.start(t);
    if (dura) {
      g.gain.setValueAtTime(volume, t + dura);
      g.gain.setTargetAtTime(0, t + dura, 0.03);
      fonte.stop(t + dura + 0.2);
    }
  }

  percussao(peca: Peca, t: number, marca = 'x') {
    const base = NOME_DA_PECA[peca]?.(marca) ?? (peca as keyof typeof sons.percussao);
    const { arquivos, volume } = sons.percussao[base];
    // alterna as gravações e varia um pouco a força, como um músico
    const nome = arquivos[this.vez++ % arquivos.length];
    const forca = (marca === 'x' ? 0.72 : 1) * (0.92 + Math.random() * 0.16);
    const abafado = peca === 'surdo' && marca === 'x';
    this.soar(nome, this.bateria, t, volume * forca, 1, abafado ? 0.12 : undefined);
  }

  /** Usa a gravação mais próxima e ajusta a afinação. */
  private tocarNota(instrumento: keyof typeof sons.notas, frequencia: number, destino: AudioNode, t: number, dura: number, volume: number) {
    let melhor = sons.notas[instrumento][0] as [string, number];
    for (const n of sons.notas[instrumento] as [string, number][]) {
      if (Math.abs(Math.log(frequencia / n[1])) < Math.abs(Math.log(frequencia / melhor[1]))) melhor = n;
    }
    this.soar(melhor[0], destino, t, volume, frequencia / melhor[1], dura);
  }

  /** Nota do teclado do palco: soa enquanto a tecla está apertada. Devolve a função que solta. */
  tecla(instrumento: keyof typeof sons.notas, frequencia: number): () => void {
    let melhor = sons.notas[instrumento][0] as [string, number];
    for (const n of sons.notas[instrumento] as [string, number][]) {
      if (Math.abs(Math.log(frequencia / n[1])) < Math.abs(Math.log(frequencia / melhor[1]))) melhor = n;
    }
    const buffer = cache.get(melhor[0]);
    if (!buffer) return () => {};
    const fonte = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: frequencia / melhor[1] });
    const g = new GainNode(this.ctx, { gain: instrumento === 'sanfona' ? 0.7 : 0.95 });
    fonte.connect(g).connect(this.acordes);
    fonte.start();
    return () => {
      g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      fonte.stop(this.ctx.currentTime + 0.3);
    };
  }

  nota(grave: number, t: number, dura: number) {
    this.tocarNota('baixo', grave, this.baixo, t, dura, 0.9);
  }

  acorde(timbre: Timbre, notas: number[], t: number, dura: number) {
    const instrumento = timbre === 'sanfona' ? 'sanfona' : 'violao';
    const oitava = timbre === 'cavaco' ? 2 : 1;
    const atraso = timbre === 'violao' ? 0.016 : timbre === 'cavaco' ? 0.008 : 0; // palhetada
    notas.forEach((f, i) => this.tocarNota(instrumento, f * oitava, this.acordes, t + i * atraso, dura, instrumento === 'sanfona' ? 0.22 : 0.34));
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
