import { AntiMicrofonia } from './antimicrofonia';
import urlLimitador from './limiter.worklet.ts?worker&url';
import { EFEITOS, type Efeito } from './efeitos';
import { Processador, dB } from './eq';
import { buzinaCarreta, ruidoRosa, sirenePolicia } from './generators';
import type { AjusteEq } from './presets';

export type Lado = 'A' | 'B';
export interface Faixa { nome: string; blob: Blob; }

type Sessao = { audioSession?: { type: string } };
const tipoDeSessao = (t: string) => { const s = (navigator as Sessao).audioSession; if (s) s.type = t; };

export type IdCanal = 'mic' | 'A' | 'B' | 'sirene' | 'buzina' | 'online';
export const CANAIS: IdCanal[] = ['mic', 'A', 'B', 'sirene', 'buzina', 'online'];

/** Só Chrome e Edge de computador entregam o som de outra aba. */
export const podeCapturar = () =>
  !!navigator.mediaDevices?.getDisplayMedia &&
  'suppressLocalAudioPlayback' in navigator.mediaDevices.getSupportedConstraints() &&
  !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) &&
  // tablets podem se apresentar como computador; o toque como ponteiro principal entrega
  !matchMedia('(pointer: coarse)').matches;
export interface ControlesCanal { ganho: number; agudo: number; medioAgudo: number; medioGrave: number; grave: number; volume: number; mudo: boolean; }
export const canalPadrao = (): ControlesCanal => ({ ganho: 0, agudo: 0, medioAgudo: 0, medioGrave: 0, grave: 0, volume: 0.8, mudo: false });

/** Efeitos que usam um arquivo de public/sons no lugar do som calculado. */
const GRAVADOS: Partial<Record<Efeito, string>> = { Corneta: 'corneta', Explosão: 'explosao', Grave: 'grave', Fogos: 'fogos', Contagem: 'contagem' };
/** Gravações longas: apertar de novo enquanto soam faz parar. */
const PARAM_NO_SEGUNDO_TOQUE: Efeito[] = ['Corneta', 'Fogos', 'Contagem'];

class Canal {
  readonly entrada: GainNode;
  readonly saida: GainNode;
  /** Medidor depois do ganho e do EQ, para os LEDs de sinal e clip. */
  readonly medidor: AnalyserNode;
  private filtros: BiquadFilterNode[];
  constructor(private ctx: AudioContext) {
    this.entrada = new GainNode(ctx);
    this.filtros = [
      new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 8000 }),
      new BiquadFilterNode(ctx, { type: 'peaking', frequency: 2500, Q: 0.8 }),
      new BiquadFilterNode(ctx, { type: 'peaking', frequency: 500, Q: 0.8 }),
      new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 100 }),
    ];
    this.saida = new GainNode(ctx);
    this.medidor = new AnalyserNode(ctx, { fftSize: 1024 });
    let fim: AudioNode = this.entrada;
    for (const f of this.filtros) fim = fim.connect(f);
    fim.connect(this.medidor);
    fim.connect(this.saida);
  }
  ajustar(c: ControlesCanal) {
    const t = this.ctx.currentTime;
    this.entrada.gain.setTargetAtTime(dB(c.ganho), t, 0.02);
    [c.agudo, c.medioAgudo, c.medioGrave, c.grave].forEach((g, i) => this.filtros[i].gain.setTargetAtTime(g, t, 0.02));
    this.saida.gain.setTargetAtTime(c.mudo ? 0 : c.volume ** 2, t, 0.02);
  }
}

export class Deck {
  readonly audio = new Audio();
  fila: Faixa[] = [];
  indice = -1;
  private url = '';
  aoMudar: () => void = () => {};

  constructor(readonly lado: Lado) {
    this.audio.preload = 'auto';
    this.audio.addEventListener('ended', () => { if (!this.audio.loop) this.pular(1); });
    for (const e of ['play', 'pause', 'loadedmetadata', 'error']) this.audio.addEventListener(e, () => this.aoMudar());
  }

  get nome() { return this.fila[this.indice]?.nome ?? ''; }

  carregar(fila: Faixa[], indice = 0) {
    this.fila = fila;
    this.abrir(indice);
  }

  /** Toca a música escolhida na lista carregada. */
  tocar(i: number) {
    if (!this.fila[i]) return;
    this.abrir(i);
    void this.audio.play().catch(() => this.aoMudar());
  }

  private abrir(i: number) {
    const faixa = this.fila[i];
    if (!faixa) return;
    this.indice = i;
    URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(faixa.blob);
    this.audio.src = this.url;
    this.aoMudar();
  }

  pular(passo: number) {
    const i = this.indice + passo;
    if (!this.fila[i]) return this.aoMudar();
    this.tocar(i);
  }
}

export class Motor {
  ctx?: AudioContext;
  readonly decks: Record<Lado, Deck> = { A: new Deck('A'), B: new Deck('B') };
  readonly controles = Object.fromEntries(CANAIS.map((id) => [id, canalPadrao()])) as Record<IdCanal, ControlesCanal>;
  cruzado = 0.5;
  volumeMaster = 0.7;
  reducao = 1;
  analisador?: AnalyserNode;
  private proc?: Processador;
  private master?: GainNode;
  private barramento?: GainNode;
  private lados?: Record<Lado, GainNode>;
  private canais?: Record<IdCanal, Canal>;
  private fonteMic?: MediaStreamAudioSourceNode;
  private antiApito?: AntiMicrofonia;
  usarAntiApito = true;
  aoCortarApito: () => void = () => {};
  private fonteSirene?: AudioBufferSourceNode;
  private sonsEfeitos: Partial<Record<Efeito, AudioBuffer>> = {};
  private longos: Partial<Record<Efeito, AudioBufferSourceNode>> = {};
  private somSirene?: Promise<AudioBuffer>;
  private querSirene = false;
  private somBuzina?: Promise<AudioBuffer | undefined>;
  private fonteBuzina?: AudioBufferSourceNode;
  private fluxoOnline?: MediaStream;
  private fonteOnline?: MediaStreamAudioSourceNode;
  aoMudarOnline: (() => void)[] = [];
  /** Medidores da saída, esquerda e direita. */
  saidaLR?: AnalyserNode[];
  private fluxoMic?: MediaStream;
  private fonteTeste?: AudioScheduledSourceNode;
  private limite?: AudioWorkletNode | DynamicsCompressorNode;
  private pronto?: Promise<void>;
  private ajuste?: AjusteEq;

  /** Precisa ser chamado a partir de um toque do usuário. */
  iniciar(): Promise<void> {
    this.pronto ??= this.montar();
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
    return this.pronto;
  }

  private async montar() {
    tipoDeSessao('playback'); // iPhone: toca mesmo com a chave no silencioso
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'playback' }));
    void ctx.resume();
    this.barramento = new GainNode(ctx);
    this.proc = new Processador(ctx);
    this.master = new GainNode(ctx, { gain: this.volumeMaster ** 2 });
    this.analisador = new AnalyserNode(ctx, { fftSize: 8192, smoothingTimeConstant: 0.7 });
    this.lados = { A: new GainNode(ctx), B: new GainNode(ctx) };

    const canais = (this.canais = {} as Record<IdCanal, Canal>);
    for (const id of CANAIS) {
      const canal = (canais[id] = new Canal(ctx));
      canal.saida.connect(id === 'A' || id === 'B' ? this.lados[id] : this.barramento);
      canal.ajustar(this.controles[id]);
    }
    this.lados.A.connect(this.barramento);
    this.lados.B.connect(this.barramento);
    for (const lado of ['A', 'B'] as Lado[]) ctx.createMediaElementSource(this.decks[lado].audio).connect(canais[lado].entrada);
    this.barramento.connect(this.proc.entrada);
    this.proc.saida.connect(this.master);
    this.cruzar(this.cruzado);
    if (this.ajuste) this.proc.aplicar(this.ajuste);

    try {
      await ctx.audioWorklet.addModule(urlLimitador);
      const no = new AudioWorkletNode(ctx, 'limitador', { outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
      no.port.onmessage = (e) => (this.reducao = e.data);
      this.limite = no;
    } catch {
      // navegador sem AudioWorklet: compressor forte no lugar
      this.limite = new DynamicsCompressorNode(ctx, { ratio: 20, knee: 0, attack: 0.003, release: 0.15 });
    }
    this.master.connect(this.limite).connect(this.analisador).connect(ctx.destination);
    const divisor = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
    this.analisador.connect(divisor);
    this.saidaLR = [0, 1].map((i) => {
      const a = new AnalyserNode(ctx, { fftSize: 1024 });
      divisor.connect(a, i);
      return a;
    });
    this.ajustarTeto();
  }

  private ajustarTeto() {
    if (!this.limite || !this.ajuste) return;
    if (this.limite instanceof DynamicsCompressorNode) this.limite.threshold.value = this.ajuste.teto - 2;
    else this.limite.parameters.get('teto')!.value = dB(this.ajuste.teto);
  }

  aplicarEq(a: AjusteEq) {
    this.ajuste = a;
    this.proc?.aplicar(a);
    this.ajustarTeto();
  }

  ajustarMaster(v: number) {
    this.volumeMaster = v;
    if (this.ctx) this.master!.gain.setTargetAtTime(v ** 2, this.ctx.currentTime, 0.02);
  }

  /** 0 = só A, 1 = só B. No meio os dois ficam cheios. */
  cruzar(x: number) {
    this.cruzado = x;
    if (!this.ctx || !this.lados) return;
    this.lados.A.gain.setTargetAtTime(Math.min(1, Math.cos((x * Math.PI) / 2) * Math.SQRT2), this.ctx.currentTime, 0.02);
    this.lados.B.gain.setTargetAtTime(Math.min(1, Math.sin((x * Math.PI) / 2) * Math.SQRT2), this.ctx.currentTime, 0.02);
  }

  ajustar(id: IdCanal) { this.canais?.[id].ajustar(this.controles[id]); }
  medidor(id: IdCanal) { return this.canais?.[id].medidor; }
  get apitosCortados() { return this.antiApito?.frequencias ?? []; }
  antiMicrofonia(ligar: boolean) {
    this.usarAntiApito = ligar;
    this.antiApito?.usar(ligar);
  }
  zerarApitos() { this.antiApito?.zerar(); }
  get micLigado() { return !!this.fonteMic; }
  get sireneLigada() { return !!this.fonteSirene; }

  async sirene(ligar: boolean) {
    this.querSirene = ligar;
    await this.iniciar();
    const buffer = ligar ? await (this.somSirene ??= this.gravacao('sirene').then((b) => b ?? sirenePolicia(this.ctx!).buffer!)) : undefined;
    this.fonteSirene?.stop();
    this.fonteSirene = undefined;
    // pode ter sido desligada enquanto o som carregava
    if (!buffer || !this.querSirene) return;
    const fonte = new AudioBufferSourceNode(this.ctx!, { buffer, loop: true });
    fonte.connect(new GainNode(this.ctx!, { gain: 0.6 })).connect(this.canais!.sirene.entrada);
    fonte.start();
    this.fonteSirene = fonte;
  }

  /** Som gravado que vem com o app; sem o arquivo, quem chama usa o som calculado. */
  private async gravacao(nome: string): Promise<AudioBuffer | undefined> {
    try {
      const r = await fetch(`./sons/${nome}.m4a`);
      return r.ok ? await this.ctx!.decodeAudioData(await r.arrayBuffer()) : undefined;
    } catch {
      return undefined;
    }
  }

  async buzina() {
    await this.iniciar();
    // apertar de novo enquanto soa faz parar
    if (this.fonteBuzina) {
      this.fonteBuzina.stop();
      this.fonteBuzina = undefined;
      return;
    }
    const buffer = await (this.somBuzina ??= this.gravacao('carreta'));
    if (!buffer) return void buzinaCarreta(this.ctx!, this.canais!.buzina.entrada);
    const fonte = (this.fonteBuzina = new AudioBufferSourceNode(this.ctx!, { buffer }));
    fonte.connect(new GainNode(this.ctx!, { gain: 0.8 })).connect(this.canais!.buzina.entrada);
    fonte.onended = () => { if (this.fonteBuzina === fonte) this.fonteBuzina = undefined; };
    fonte.start();
  }

  /** Os efeitos saem pelo canal da buzina, que controla o volume e o EQ deles. */
  async efeito(nome: Efeito) {
    await this.iniciar();
    const ctx = this.ctx!;
    const soando = this.longos[nome];
    if (soando) {
      soando.stop();
      delete this.longos[nome];
      return;
    }
    const buffer = (this.sonsEfeitos[nome] ??= await this.criarEfeito(nome));
    const fonte = new AudioBufferSourceNode(ctx, { buffer });
    fonte.connect(new GainNode(ctx, { gain: 0.95 })).connect(this.canais!.buzina.entrada);
    fonte.start();
    if (!PARAM_NO_SEGUNDO_TOQUE.includes(nome)) return;
    this.longos[nome] = fonte;
    fonte.onended = () => { if (this.longos[nome] === fonte) delete this.longos[nome]; };
  }

  private async criarEfeito(nome: Efeito): Promise<AudioBuffer> {
    const ctx = this.ctx!;
    const arquivo = GRAVADOS[nome];
    const gravado = arquivo ? await this.gravacao(arquivo) : undefined;
    if (gravado) return gravado;
    const lados = EFEITOS[nome](ctx.sampleRate);
    const buffer = ctx.createBuffer(2, lados[0].length, ctx.sampleRate);
    lados.forEach((d, i) => buffer.getChannelData(i).set(d));
    return buffer;
  }

  get onlineLigado() { return !!this.fluxoOnline; }

  /** Puxa o som da aba da plataforma para o canal ONLINE e silencia o original. */
  async ligarOnline(): Promise<void> {
    const fluxo = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'browser' },
      audio: { suppressLocalAudioPlayback: true, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      // a própria aba fica de fora: capturá-la daria microfonia
      selfBrowserSurface: 'exclude', systemAudio: 'exclude', surfaceSwitching: 'include',
    } as DisplayMediaStreamOptions);
    const parar = () => fluxo.getTracks().forEach((t) => t.stop());
    const video = fluxo.getVideoTracks()[0];
    if (video?.getSettings().displaySurface !== 'browser') { parar(); throw new Error('escolha uma aba'); }
    if (!fluxo.getAudioTracks().length) { parar(); throw new Error('sem áudio'); }
    video.enabled = false;
    await this.iniciar();
    this.desligarOnline();
    this.fluxoOnline = fluxo;
    this.fonteOnline = this.ctx!.createMediaStreamSource(new MediaStream(fluxo.getAudioTracks()));
    this.fonteOnline.connect(this.canais!.online.entrada);
    for (const t of fluxo.getTracks()) t.addEventListener('ended', () => { if (this.fluxoOnline === fluxo) this.desligarOnline(); });
    this.aoMudarOnline.forEach((f) => f());
  }

  desligarOnline() {
    if (!this.fluxoOnline) return;
    this.fonteOnline?.disconnect();
    this.fluxoOnline.getTracks().forEach((t) => t.stop());
    this.fluxoOnline = this.fonteOnline = undefined;
    this.aoMudarOnline.forEach((f) => f());
  }

  private pedirMic() {
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  }

  async ligarMic(ligar: boolean) {
    await this.iniciar();
    if (!ligar) {
      this.fluxoMic?.getTracks().forEach((t) => t.stop());
      this.fonteMic?.disconnect();
      this.antiApito?.parar();
      this.fonteMic = this.fluxoMic = undefined;
      tipoDeSessao('playback');
      return;
    }
    if (this.fonteMic) return;
    tipoDeSessao('play-and-record');
    this.fluxoMic = await this.pedirMic();
    this.fonteMic = this.ctx!.createMediaStreamSource(this.fluxoMic);
    if (!this.antiApito) {
      this.antiApito = new AntiMicrofonia(this.ctx!);
      this.antiApito.saida.connect(this.canais!.mic.entrada);
      this.antiApito.aoCortar = () => this.aoCortarApito();
    }
    this.antiApito.usar(this.usarAntiApito);
    this.antiApito.iniciar();
    this.fonteMic.connect(this.antiApito.entrada);
  }

  /** Microfone só para medir: não vai para a saída. */
  async ouvirAmbiente(): Promise<{ analisador: AnalyserNode; parar: () => void }> {
    await this.iniciar();
    tipoDeSessao('play-and-record');
    const fluxo = await this.pedirMic();
    const fonte = this.ctx!.createMediaStreamSource(fluxo);
    const analisador = new AnalyserNode(this.ctx!, { fftSize: 8192, smoothingTimeConstant: 0.85 });
    fonte.connect(analisador);
    return {
      analisador,
      parar: () => {
        fonte.disconnect();
        fluxo.getTracks().forEach((t) => t.stop());
        if (!this.fonteMic) tipoDeSessao('playback');
      },
    };
  }

  async teste(tipo: 'ruido' | number | null) {
    this.fonteTeste?.stop();
    this.fonteTeste = undefined;
    if (tipo === null) return;
    await this.iniciar();
    const ctx = this.ctx!;
    const fonte = tipo === 'ruido' ? ruidoRosa(ctx) : new OscillatorNode(ctx, { frequency: tipo });
    fonte.connect(new GainNode(ctx, { gain: tipo === 'ruido' ? 0.5 : 0.25 })).connect(this.barramento!);
    fonte.start();
    this.fonteTeste = fonte;
  }

  get tocando() {
    return !!this.fonteTeste || this.onlineLigado || this.sireneLigada || Object.values(this.decks).some((d) => !d.audio.paused);
  }
}

export const motor = new Motor();
