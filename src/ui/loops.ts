import { motor } from '../audio/engine';
import { ateProximoCompasso, duracaoCompassos, encaixarVirada, compassoDaVirada, limitarTrecho, paraWav, planoVirada, semSilencio } from '../audio/corte';
import { ESTILOS } from '../audio/estilos';
import { bpmDoNome, detectarBpm } from '../audio/tempo';
import * as bib from '../storage/library';
import { avisar, botao, cartao, el, escolherArquivo, linha } from './dom';
import { fader } from './fader';

const LIMITE_MB = 40;
const LIMITE_S = 1200;
const LONGO_S = 120; // acima disso, guarda só um pedaço

interface Trecho { buffer: AudioBuffer; inicio: number; fim: number; }

/** Descobre o BPM e corta o trecho em compassos inteiros, para repetição e virada saírem no tempo. */
function ajustarSozinho(l: bib.Loop, b: AudioBuffer) {
  const bpm = bpmDoNome(l.nome) ?? detectarBpm(b.getChannelData(0), b.sampleRate);
  if (!bpm) return;
  l.bpm = bpm;
  const compasso = duracaoCompassos(bpm, 1);
  // arquivo curto já é o loop; num vídeo longo, pega 4 compassos
  const curto = b.duration <= 30;
  const n = curto ? Math.max(1, Math.round((l.fim - l.inicio) / compasso)) : 4;
  [l.inicio, l.fim] = limitarTrecho(l.inicio, l.inicio + n * compasso, b.duration);
}

/** De um arquivo longo (vídeo com a batida repetida) guarda só 16 compassos, para abrir rápido no tablet. */
function encurtar(l: bib.Loop, b: AudioBuffer) {
  const compasso = l.bpm ? duracaoCompassos(l.bpm, 1) : 0;
  const de = l.inicio + 2 * compasso; // pula a entrada
  const ate = Math.min(b.duration, de + (compasso ? 16 * compasso : 60));
  const [i0, i1] = [Math.round(de * b.sampleRate), Math.round(ate * b.sampleRate)];
  const canais = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c).subarray(i0, i1));
  l.blob = new Blob([paraWav(canais, b.sampleRate)], { type: 'audio/wav' });
  l.inicio = 0;
  l.fim = compasso ? 4 * compasso : (i1 - i0) / b.sampleRate;
}

export function telaLoops(aoTocar: () => void) {
  let lista: bib.Loop[] = [];
  let atual: bib.Loop | undefined;
  let fonte: AudioBufferSourceNode | undefined;
  let ganho: GainNode | undefined;
  let buffer: AudioBuffer | undefined;
  let volume = 0.8;
  let pedido = 0;
  // para saber em que ponto do loop estamos: posição (no áudio) num instante do relógio
  let ancora = { t: 0, pos: 0 };
  let corte: GainNode | undefined; // abaixa o loop enquanto a virada toca
  let pedacos: AudioBufferSourceNode[] = [];
  let fimVirada = 0;
  let avisoVirada = 0;
  let gravadas: (Trecho | undefined)[] = []; // viradas importadas da base atual, já decodificadas

  const ouvintes: (() => void)[] = [];
  const itens = el('ul', { className: 'musicas' });
  const painel = el('div', { className: 'painel-loop' });
  const estilo = el('select', { ariaLabel: 'Estilo do loop' }, ...[...Object.keys(ESTILOS), 'Seresta', 'Outro'].map((n) => new Option(n, n)));

  const decodificar = async (blob: Blob) => motor.ctx!.decodeAudioData(await blob.arrayBuffer());

  async function lerVirada(blob: Blob): Promise<Trecho> {
    const b = await decodificar(blob);
    const [inicio, fim] = semSilencio(b.getChannelData(0), b.sampleRate);
    return { buffer: b, inicio, fim };
  }

  function cancelarVirada() {
    for (const f of pedacos) { f.stop(); f.disconnect(); }
    pedacos = [];
    clearTimeout(avisoVirada);
    fimVirada = 0;
    if (corte) { corte.gain.cancelScheduledValues(0); corte.gain.value = 1; }
  }

  function virar(tipo = 1, final = false) {
    if (!fonte || !atual || !buffer || !corte || !ganho) return avisar('Toque o loop primeiro');
    if (!atual.bpm) return avisar('Informe o BPM do loop e toque em "Ajustar" para a virada entrar no tempo');
    const agora = motor.ctx!.currentTime;
    if (agora < fimVirada) return; // já tem uma virada a caminho
    cancelarVirada();
    const v = atual.velocidade;
    const compasso = duracaoCompassos(atual.bpm, 1);
    const posicao = Math.max(0, ancora.pos + (agora - ancora.t) * v);
    const propria = gravadas[tipo - 1];
    const marcada = !propria && tipo === 1 && atual.virada !== undefined;
    let t: number; // início do compasso da virada, no relógio do áudio
    let dura = compasso / v;
    let entra: number; // quando a base muda de volume
    let base = 0;
    let plano: { em: number; de: number; dura: number; volume: number }[];
    if (propria || marcada) {
      // gravação pronta: substitui a base a partir do próximo compasso
      t = agora + ateProximoCompasso(posicao, compasso) / v;
      const encaixe = propria ? encaixarVirada(propria.fim - propria.inicio, compasso) : { atraso: 0, toca: compasso, dura: compasso };
      dura = encaixe.dura / v;
      entra = t + encaixe.atraso / v;
      plano = [{ em: encaixe.atraso, de: propria ? propria.inicio : atual.virada!, dura: encaixe.toca, volume: 1 }];
    } else {
      // virada do próprio loop: a base segue (mais baixa) e os golpes entram por cima
      const golpes = planoVirada(compasso, tipo);
      const inicioCompasso = compassoDaVirada(posicao, compasso, golpes[0].em);
      t = agora + (inicioCompasso - posicao) / v;
      entra = t + golpes[0].em / v;
      base = 0.55;
      plano = golpes.map((p) => ({ ...p, de: atual!.inicio + p.de }));
    }
    corte.gain.setValueAtTime(1, entra - 0.005);
    corte.gain.linearRampToValueAtTime(base, entra);
    corte.gain.setValueAtTime(base, t + dura - 0.005);
    corte.gain.linearRampToValueAtTime(1, t + dura);
    for (const p of plano) {
      const f = new AudioBufferSourceNode(motor.ctx!, { buffer: propria?.buffer ?? buffer, playbackRate: v });
      const g = new GainNode(motor.ctx!, { gain: 0 });
      const ini = t + p.em / v;
      const fim = ini + p.dura / v;
      g.gain.setValueAtTime(0, ini);
      g.gain.linearRampToValueAtTime(p.volume, ini + 0.004);
      g.gain.setValueAtTime(p.volume, fim - 0.008);
      g.gain.linearRampToValueAtTime(0, fim);
      f.connect(g).connect(ganho);
      f.start(ini, p.de);
      f.stop(fim);
      pedacos.push(f);
    }
    fimVirada = t + dura;
    if (final) {
      // a base para no fim da virada
      fonte.stop(fimVirada);
      avisoVirada = window.setTimeout(parar, (fimVirada - agora) * 1000 + 50);
    } else avisoVirada = window.setTimeout(desenharPainel, (fimVirada - agora) * 1000 + 50);
    desenharPainel();
  }

  function calar() {
    cancelarVirada();
    fonte?.stop();
    fonte?.disconnect();
    fonte = undefined;
    motor.ritmoTocando = false;
  }

  function parar() {
    pedido++;
    calar();
    desenhar();
  }

  function soar(atraso = 0) {
    if (!atual || !buffer) return;
    calar();
    aoTocar(); // o ritmo programado e o loop não tocam juntos
    ganho ??= new GainNode(motor.ctx!);
    ganho.connect(motor.entradaRitmo);
    ganho.gain.value = volume;
    if (!corte) { corte = new GainNode(motor.ctx!); corte.connect(ganho); }
    fonte = new AudioBufferSourceNode(motor.ctx!, { buffer, loop: true, loopStart: atual.inicio, loopEnd: atual.fim, playbackRate: atual.velocidade });
    fonte.connect(corte);
    ancora = { t: motor.ctx!.currentTime + atraso, pos: 0 };
    fonte.start(ancora.t, atual.inicio);
    motor.ritmoTocando = true;
  }

  async function tocar(l: bib.Loop, entrada?: (bpm: number) => number) {
    const vez = ++pedido;
    await motor.iniciar();
    try {
      const b = await decodificar(l.blob);
      if (vez !== pedido) return; // o usuário já pediu outra coisa
      if (!l.bpm) { ajustarSozinho(l, b); await bib.gravarLoop(l); }
      const lidas = await Promise.all([0, 1, 2].map((n) => {
        const a = l.viradas?.[n];
        return a ? lerVirada(a.blob).catch(() => (avisar(`Não consegui ler a virada ${n + 1}`), undefined)) : undefined;
      }));
      if (vez !== pedido) return;
      gravadas = lidas;
      atual = l;
      buffer = b;
      soar(entrada && l.bpm ? entrada(l.bpm * l.velocidade) : 0);
    } catch {
      avisar('Não consegui tocar este arquivo');
    }
    desenhar();
  }

  function campo(rotulo: string, chave: 'inicio' | 'fim') {
    const i = el('input', { type: 'number', step: '0.01', min: '0', inputMode: 'decimal', value: atual![chave].toFixed(2) });
    i.onchange = async () => {
      [atual!.inicio, atual!.fim] = limitarTrecho(chave === 'inicio' ? Number(i.value) : atual!.inicio, chave === 'fim' ? Number(i.value) : atual!.fim, buffer!.duration);
      await bib.gravarLoop(atual!);
      if (fonte) soar();
      desenhar();
    };
    return el('label', { className: 'campo' }, rotulo, i);
  }

  function mudarVelocidade(v: number) {
    const l = atual!;
    if (fonte) {
      cancelarVirada();
      const agora = motor.ctx!.currentTime;
      ancora = { t: agora, pos: ancora.pos + (agora - ancora.t) * l.velocidade };
      fonte.playbackRate.setValueAtTime(v, agora);
    }
    l.velocidade = v;
    void bib.gravarLoop(l);
  }

  /** Para loops com BPM conhecido: o fim sai da conta, sem depender do ouvido. */
  function porBpm() {
    const bpm = el('input', { type: 'number', min: '40', max: '220', inputMode: 'decimal', placeholder: 'ex.: 82', value: atual!.bpm ? String(atual!.bpm) : '' });
    const compassos = el('select', {}, ...[1, 2, 4, 8, 16].map((n) => new Option(String(n), String(n))));
    compassos.value = '4';
    const aplicar = botao('Ajustar', async () => {
      const v = Number(bpm.value);
      if (!(v >= 40 && v <= 220)) return avisar('Informe o BPM entre 40 e 220');
      [atual!.inicio, atual!.fim] = limitarTrecho(atual!.inicio, atual!.inicio + duracaoCompassos(v, Number(compassos.value)), buffer!.duration);
      atual!.bpm = v;
      await bib.gravarLoop(atual!);
      if (fonte) soar();
      desenhar();
    });
    return el('div', { className: 'linha trecho' }, el('label', { className: 'campo' }, 'BPM original', bpm), el('label', { className: 'campo' }, 'Compassos', compassos), aplicar);
  }

  function campoVirada() {
    const i = el('input', { type: 'number', step: '0.01', min: '0', inputMode: 'decimal', placeholder: 'vazio = feita do loop', value: atual!.virada?.toFixed(2) ?? '' });
    i.onchange = async () => {
      cancelarVirada();
      atual!.virada = i.value === '' ? undefined : Math.max(0, Math.min(Number(i.value) || 0, buffer!.duration - 0.5));
      await bib.gravarLoop(atual!);
      desenharPainel();
    };
    return el('label', { className: 'campo' }, 'Virada gravada no arquivo começa em (s), se houver', i);
  }

  async function trocarVirada(n: number, arquivo: File | null) {
    const l = atual!;
    let lida: Trecho | undefined;
    if (arquivo) {
      if (arquivo.size > 10e6) return avisar('Virada grande demais (máximo 10 MB)');
      try { lida = await lerVirada(arquivo); } catch { return avisar('Não consegui ler o áudio deste arquivo'); }
      if (lida.fim - lida.inicio > 20) return avisar('Use uma virada de até 20 segundos');
    }
    if (atual !== l) return;
    const viradas = [0, 1, 2].map((i) => l.viradas?.[i] ?? null);
    viradas[n] = arquivo ? { nome: arquivo.name.replace(/\.[^.]+$/, ''), blob: arquivo.slice(0, arquivo.size, arquivo.type) } : null;
    const antes = l.viradas;
    l.viradas = viradas;
    try { await bib.gravarLoop(l); } catch { l.viradas = antes; return avisar('Sem espaço no aparelho para guardar a virada'); }
    cancelarVirada();
    gravadas[n] = lida;
    desenharPainel();
  }

  function viradasImportadas() {
    return el('div', {}, el('p', { className: 'faixa' }, 'Viradas desta base'), ...[0, 1, 2].map((n) => {
      const a = atual!.viradas?.[n];
      return el('div', { className: 'linha virada-arquivo' },
        el('div', {}, el('b', {}, `Virada ${n + 1}`), el('small', {}, a ? a.nome : 'automática')),
        botao('🥁', () => virar(n + 1)),
        botao('Importar', async () => {
          const [f] = await escolherArquivo('audio/*,video/mp4');
          if (f) await trocarVirada(n, f);
        }),
        a ? botao('✕', () => trocarVirada(n, null)) : null);
    }));
  }

  function desenharPainel() {
    ouvintes.forEach((f) => f());
    if (!atual || !buffer) return painel.replaceChildren();
    const l = atual;
    const base = l.bpm ?? 100;
    const andamento = fader({ rotulo: l.bpm ? 'BPM' : 'Velocidade', min: Math.round(base * 0.7), max: Math.round(base * 1.3), passo: 1,
      valor: Math.round(base * l.velocidade), neutro: Math.round(base), horizontal: true,
      formato: (v) => (l.bpm ? v + ' BPM' : v + '%'), aoMudar: (v) => mudarVelocidade(v / base) });
    const vol = fader({ rotulo: 'Volume do loop', min: 0, max: 1, passo: 0.01, valor: volume, neutro: 0.8, horizontal: true,
      formato: (v) => Math.round(v * 100) + '%', aoMudar: (v) => { volume = v; if (ganho) ganho.gain.value = v; } });
    painel.replaceChildren(
      el('p', { className: 'faixa' }, l.nome),
      linha(botao(fonte ? '⏹ Parar loop' : '▶ Tocar loop', () => (fonte ? parar() : tocar(l)), 'grande'),
        botao(motor.ctx && motor.ctx.currentTime < fimVirada ? 'Virada…' : '🥁 Virada', () => virar(), motor.ctx && motor.ctx.currentTime < fimVirada ? 'grande ativo' : 'grande')),
      andamento.raiz, vol.raiz,
      el('div', { className: 'linha trecho' }, campo('Começa em (s)', 'inicio'), campo('Termina em (s)', 'fim')),
      porBpm(),
      viradasImportadas(),
      campoVirada(),
      el('p', { className: 'nota' }, 'O BPM é descoberto sozinho. Se errar (metade ou dobro, por exemplo), corrija em "BPM original". Mudar o andamento muda um pouco o tom.'));
  }

  function desenhar() {
    itens.replaceChildren(...lista.map((l) => el('li', {},
      el('div', {}, el('b', {}, l.nome), el('small', {}, l.estilo)),
      linha(
        botao(fonte && atual?.id === l.id ? '⏹' : '▶', () => (fonte && atual?.id === l.id ? parar() : tocar(l)), fonte && atual?.id === l.id ? 'ativo' : ''),
        botao('✕', async () => {
          if (!confirm(`Apagar o loop "${l.nome}"?`)) return;
          if (atual?.id === l.id) { pedido++; calar(); atual = buffer = undefined; }
          await bib.apagarLoop(l.id);
          await atualizar();
        })))));
    if (!lista.length) itens.append(el('li', { className: 'nota' }, 'Nenhum loop ainda. Importe arquivos que você gravou ou tem permissão para usar.'));
    desenharPainel();
  }

  async function atualizar() {
    lista = (await bib.loops()).sort((a, b) => a.estilo.localeCompare(b.estilo) || a.nome.localeCompare(b.nome, 'pt-BR'));
    desenhar();
  }

  const importar = botao('Importar loop', async () => {
    void motor.iniciar();
    const [arquivo] = await escolherArquivo('audio/*,video/mp4');
    if (!arquivo) return;
    if (arquivo.size > LIMITE_MB * 1e6) return avisar(`Arquivo grande demais (máximo ${LIMITE_MB} MB)`);
    await motor.iniciar();
    avisar('Lendo o arquivo…');
    let b: AudioBuffer;
    try { b = await decodificar(arquivo); } catch { return avisar('Não consegui ler o áudio deste arquivo'); }
    if (b.duration > LIMITE_S) return avisar('Use um arquivo de até 20 minutos');
    const [inicio, fim] = semSilencio(b.getChannelData(0), b.sampleRate);
    const novo: bib.Loop = { id: bib.novoId(), nome: arquivo.name.replace(/\.[^.]+$/, ''), estilo: estilo.value, inicio, fim, velocidade: 1, blob: arquivo.slice(0, arquivo.size, arquivo.type) };
    ajustarSozinho(novo, b);
    if (b.duration > LONGO_S) encurtar(novo, b);
    try {
      await navigator.storage?.persist?.();
      await bib.gravarLoop(novo);
    } catch {
      return avisar('Sem espaço no aparelho para guardar o loop');
    }
    await atualizar();
    avisar(novo.bpm ? `Loop guardado: ${novo.bpm} BPM` : 'Loop guardado. Não achei o BPM: informe abaixo.');
  }, 'ativo');

  void atualizar().catch(() => avisar('Não consegui abrir os loops guardados'));
  const controle = {
    get loops() { return lista; },
    get atual() { return atual; },
    get tocando() { return !!fonte; },
    get virando() { return !!motor.ctx && motor.ctx.currentTime < fimVirada; },
    tocar, virar, parar,
    get bpm() { return atual?.bpm ? Math.round(atual.bpm * atual.velocidade) : undefined; },
    mudarBpm(passo: number) {
      if (!atual?.bpm) return;
      const novo = Math.min(atual.bpm * 1.3, Math.max(atual.bpm * 0.7, Math.round(atual.bpm * atual.velocidade) + passo));
      mudarVelocidade(novo / atual.bpm);
      desenharPainel();
    },
    aoMudar: (f: () => void) => void ouvintes.push(f),
  };
  return { controle, raiz: cartao('Meus loops', el('label', { className: 'campo' }, 'Estilo', estilo), importar, itens, painel), parar: () => { if (fonte) parar(); } };
}
