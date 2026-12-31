import { EFEITOS, type Efeito } from '../audio/efeitos';
import { CANAIS, motor, type ControlesCanal, type IdCanal, type Lado } from '../audio/engine';
import { novoId } from '../storage/library';
import { dados, salvar } from '../storage/settings';
import { avisar, botao, cartao, el, escolherArquivo, escolherPasta, linha, podeEscolherPasta, podeReabrirPasta, reabrirPasta } from './dom';
import { fader } from './fader';
import { alternarOnline } from './online-mesa';
import { ehMusica } from './musica-valida';
import { criarPulso } from './pulso';

const tempo = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
const NOMES: Record<IdCanal, string> = { mic: 'MIC', A: 'DECK A', B: 'DECK B', sirene: 'POLÍCIA', buzina: 'CARRETA', online: 'ONLINE' };
type Faixa = 'ganho' | 'agudo' | 'medioAgudo' | 'medioGrave' | 'grave';
const EQ: [Faixa, string][] = [['agudo', 'HIGH'], ['medioAgudo', 'MID HIGH'], ['medioGrave', 'MID LOW'], ['grave', 'LOW']];
/** Segmentos do medidor, do topo para baixo (dBFS). */
const SEGMENTOS = [-1, -6, -12, -18, -26, -36];
/** Escala do fader principal: o ganho é v², então v = 10^(dB/40). */
const ESCALA = [0, -5, -10, -20, -30, -40];

async function abrirArquivo(lado: Lado, origem: 'musicas' | 'pasta' | 'ultima' = 'musicas') {
  void motor.iniciar();
  const escolhidos = await (origem === 'pasta' ? escolherPasta('audio/*') : origem === 'ultima' ? reabrirPasta() : escolherArquivo('audio/*', true));
  // uma pasta pode trazer capas e outros arquivos junto
  const teste = new Audio();
  const musicas = escolhidos.filter((a) => ehMusica(a.name, a.type, (tipo) => !!teste.canPlayType(tipo)));
  if (!musicas.length) return escolhidos.length ? avisar('Não achei músicas nessa escolha') : undefined;
  motor.decks[lado].carregar(musicas.map((a) => ({ id: novoId(), nome: a.name, blob: a })));
  if (musicas.length > 1) avisar(`${musicas.length} músicas no deck ${lado}`);
}

/** Conector do topo da mesa: é o botão que aciona a fonte do canal. */
function conector(id: IdCanal, acao: (b: HTMLButtonElement) => unknown) {
  const b = el('button', { type: 'button', className: 'conector ' + (id === 'mic' ? 'xlr' : id === 'A' || id === 'B' ? 'rca' : 'p10'), ariaLabel: 'Entrada ' + NOMES[id] });
  b.append(el('i'), el('span', {}, NOMES[id]));
  b.onclick = () => void acao(b);
  return b;
}

function entradas() {
  const acoes: Record<IdCanal, (b: HTMLButtonElement) => unknown> = {
    mic: async (b) => {
      try { await motor.ligarMic(!motor.micLigado); }
      catch { avisar('Não foi possível usar o microfone. Verifique a permissão.'); }
      b.classList.toggle('ligado', motor.micLigado);
      if (motor.micLigado) avisar('Microfone ligado. Cuidado com microfonia.');
    },
    A: () => abrirArquivo('A'),
    B: () => abrirArquivo('B'),
    sirene: async (b) => {
      await motor.sirene(!motor.sireneLigada);
      b.classList.toggle('ligado', motor.sireneLigada);
    },
    buzina: () => motor.buzina(),
    online: () => alternarOnline(),
  };
  const botoes = CANAIS.map((id) => conector(id, acoes[id]));
  const online = botoes[CANAIS.indexOf('online')];
  motor.aoMudarOnline.push(() => online.classList.toggle('ligado', motor.onlineLigado));
  return botoes;
}

/** Liga e desliga o anti-microfonia e mostra o que está sendo cortado. */
function painelMicrofone() {
  const marca = el('input', { type: 'checkbox', checked: motor.usarAntiApito });
  const estado = el('small', {}, '');
  const mostrar = () => {
    const f = motor.apitosCortados;
    estado.textContent = !marca.checked ? 'Desligado' : f.length ? 'Cortando: ' + f.join(', ') + ' Hz' : 'Nenhum apito cortado';
  };
  marca.onchange = () => { motor.antiMicrofonia(marca.checked); mostrar(); };
  motor.aoCortarApito = mostrar;
  mostrar();
  return cartao('Microfone', el('label', { className: 'linha' }, marca, 'Anti-microfonia'), estado,
    linha(botao('Zerar filtros', () => motor.zerarApitos())),
    el('p', { className: 'nota' }, 'Deixe o microfone atrás das caixas, fale bem perto dele e suba o volume devagar. Desligue o anti-microfonia para instrumentos.'));
}

function tiraCanal(id: IdCanal, numero: number) {
  const c: ControlesCanal = motor.controles[id];
  const mudar = () => motor.ajustar(id);
  const barraEq = (chave: Faixa, rotulo: string, cor: 'vermelho' | 'azul', limite: number) => {
    const f = fader({
      rotulo: rotulo.toUpperCase().replace('GANHO', 'GAIN').replace('MID HIGH', 'MID HI').replace('MID LOW', 'MID LO'),
      min: -limite, max: limite, passo: 0.5, valor: c[chave], neutro: 0, horizontal: true, seguro: true,
      formato: (v) => (v > 0 ? '+' : '') + v + ' dB', aoMudar: (v) => { c[chave] = v; mudar(); },
    });
    f.raiz.classList.add('eq', cor);
    f.raiz.querySelector('.trilho')!.setAttribute('aria-label', `${rotulo} ${NOMES[id]}`);
    return f.raiz;
  };
  const nivel = fader({ rotulo: 'LEVEL', min: 0, max: 10, passo: 0.1, valor: c.volume * 10, neutro: 8,
    formato: (v) => v.toFixed(1), aoMudar: (v) => { c.volume = v / 10; mudar(); } });
  nivel.raiz.classList.add('nivel');
  nivel.raiz.querySelector('.trilho')!.setAttribute('aria-label', `Volume ${NOMES[id]}`);
  const mudo = el('button', { type: 'button', className: 'mudo', ariaLabel: 'Mute ' + NOMES[id], 'aria-pressed': 'false' });
  mudo.onclick = () => {
    c.mudo = !c.mudo;
    mudo.setAttribute('aria-pressed', String(c.mudo));
    mudar();
  };
  const clip = el('i', { className: 'luz vermelha' });
  const sinal = el('i', { className: 'luz verde' });
  const raiz = el('div', { className: 'canal' },
    barraEq('ganho', 'Ganho', 'vermelho', 12),
    ...EQ.map(([chave, rotulo]) => barraEq(chave, rotulo, 'azul', 15)),
    el('div', { className: 'estado' }, mudo, el('span', {}, clip, sinal)),
    nivel.raiz,
    el('b', {}, String(numero)));
  // as barras de cima formam a coluna de luz
  const coluna = [...raiz.querySelectorAll<HTMLElement>('.fader.eq')];
  return { raiz, id, clip, sinal, coluna };
}

function painelDeck(lado: Lado) {
  const deck = motor.decks[lado];
  const nome = el('p', { className: 'faixa' });
  const relogio = el('small');
  const posicao = el('input', { type: 'range', min: '0', max: '1000', value: '0', ariaLabel: 'Posição da música' });
  posicao.oninput = () => { if (deck.audio.duration) deck.audio.currentTime = (Number(posicao.value) / 1000) * deck.audio.duration; };

  const tocar = botao('▶', async () => {
    if (!deck.nome) return avisar('Carregue uma música primeiro');
    await motor.iniciar();
    if (deck.audio.paused) await deck.audio.play().catch(() => avisar('Não consegui tocar este arquivo'));
    else deck.audio.pause();
  }, 'grande');
  const repetir = botao('🔁', () => {
    deck.audio.loop = !deck.audio.loop;
    repetir.classList.toggle('ativo', deck.audio.loop);
  });

  const total = el('small');
  const lista = el('ol', { className: 'fila', ariaLabel: 'Músicas do deck ' + lado });
  let mostrada: unknown;
  let atual = -1;
  const mostrarLista = () => {
    if (mostrada !== deck.fila) {
      mostrada = deck.fila;
      atual = -1;
      total.textContent = deck.fila.length ? `${deck.fila.length} ${deck.fila.length > 1 ? 'músicas' : 'música'} na lista` : '';
      lista.replaceChildren(...deck.fila.map((m, i) => el('li', {}, botao(`${i + 1}. ${m.nome}`, async () => {
        await motor.iniciar();
        deck.tocar(i);
      }))));
    }
    if (atual === deck.indice) return;
    lista.children[atual]?.firstElementChild?.removeAttribute('aria-current');
    atual = deck.indice;
    const item = lista.children[atual] as HTMLElement | undefined;
    if (!item) return;
    item.firstElementChild!.setAttribute('aria-current', 'true');
    // rola só a lista, sem mexer na página
    lista.scrollTop = item.offsetTop - lista.clientHeight / 2 + item.clientHeight / 2;
  };

  deck.aoMudar = () => {
    mostrarLista();
    nome.textContent = deck.nome || 'Nenhuma música';
    tocar.textContent = deck.audio.paused ? '▶' : '⏸';
    if (deck.audio.error && deck.nome) avisar('Formato não suportado: ' + deck.nome);
  };
  deck.audio.addEventListener('timeupdate', () => {
    relogio.textContent = `${tempo(deck.audio.currentTime)} / ${tempo(deck.audio.duration)}`;
    posicao.value = String(deck.audio.duration ? (deck.audio.currentTime / deck.audio.duration) * 1000 : 0);
  });
  deck.aoMudar();

  return cartao('Deck ' + lado, nome, posicao, relogio,
    linha(botao('⏮', () => deck.pular(-1)), tocar, botao('⏭', () => deck.pular(1)), repetir, botao('Abrir músicas', () => abrirArquivo(lado)),
      podeEscolherPasta() ? botao('Abrir pasta', () => abrirArquivo(lado, 'pasta')) : null,
      podeReabrirPasta() ? botao('Reabrir pasta', () => abrirArquivo(lado, 'ultima')) : null),
    total, lista);
}

export function telaMesa() {
  const canais = CANAIS.map((id, i) => tiraCanal(id, i + 1));
  const cruzado = fader({ rotulo: 'A⟷B', min: 0, max: 1, passo: 0.01, valor: motor.cruzado, neutro: 0.5, horizontal: true,
    formato: (v) => (v === 0.5 ? 'A+B' : v < 0.5 ? 'A' : 'B'), aoMudar: (v) => motor.cruzar(v) });
  cruzado.raiz.classList.add('barra-mesa');
  const grave = fader({ rotulo: 'GRAVE', min: -24, max: 6, passo: 0.5, valor: dados.eq.grave, neutro: 0, horizontal: true,
    formato: (v) => v + ' dB', aoMudar: (v) => { dados.eq.grave = v; motor.aplicarEq(dados.eq); salvar(); } });
  grave.raiz.classList.add('barra-mesa');
  const master = fader({ rotulo: 'MAIN LEVEL', min: 0, max: 1, passo: 0.01, valor: motor.volumeMaster, neutro: 0.7,
    formato: (v) => (v ? Math.round(40 * Math.log10(v)) + ' dB' : '-∞'), aoMudar: (v) => motor.ajustarMaster(v) });
  master.raiz.classList.add('principal');
  master.raiz.querySelector('.trilho')!.append(...[...ESCALA, null].map((d) => {
    const marca = el('em', {}, d === null ? '∞' : String(d));
    marca.style.setProperty('--m', String(d === null ? 0 : 10 ** (d / 40)));
    return marca;
  }));

  const colunas = [0, 1].map(() => SEGMENTOS.map((d) => el('i', { className: 'luz ' + (d >= -1 ? 'vermelha' : d >= -6 ? 'amarela' : 'verde') })));
  const medidor = el('div', { className: 'medidor' }, ...colunas.map((c) => el('div', {}, ...c)));
  const energia = el('i', { className: 'luz azul' });
  const limitando = el('i', { className: 'luz vermelha' });
  const marca = el('strong', { className: 'marca-mesa' });

  // o visor e os botões comandam o último deck que começou a tocar
  let ativo: Lado = 'A';
  for (const lado of ['A', 'B'] as Lado[]) motor.decks[lado].audio.addEventListener('play', () => (ativo = lado));
  const visor = el('div', { className: 'visor', role: 'status', ariaLabel: 'Visor' });
  const tecla = (texto: string, rotulo: string, acao: () => unknown) => {
    const b = botao(texto, acao);
    b.ariaLabel = rotulo;
    return b;
  };
  const tocarPausar = tecla('▶', 'Tocar ou pausar na mesa', async () => {
    const deck = motor.decks[ativo];
    if (!deck.nome) return abrirArquivo(ativo);
    await motor.iniciar();
    if (deck.audio.paused) await deck.audio.play().catch(() => avisar('Não consegui tocar este arquivo'));
    else deck.audio.pause();
  });
  const player = el('div', { className: 'player' }, visor,
    el('div', {}, tecla('⏮', 'Música anterior', () => motor.decks[ativo].pular(-1)), tocarPausar, tecla('⏭', 'Próxima música', () => motor.decks[ativo].pular(1))));

  const mesa = el('div', { className: 'mesa' },
    el('div', { className: 'mesa-topo' }, marca, el('span', {}, energia, 'POWER')),
    el('div', { className: 'conectores' }, ...entradas()),
    el('div', { className: 'efeitos', role: 'group', ariaLabel: 'Efeitos DJ' },
      ...(Object.keys(EFEITOS) as Efeito[]).map((nome) => botao(nome, () => motor.efeito(nome)))),
    el('div', { className: 'mesa-corpo' },
      el('div', { className: 'canais' }, ...canais.map((c) => c.raiz)),
      el('div', { className: 'geral' },
        player,
        cruzado.raiz,
        grave.raiz,
        el('div', { className: 'saida' }, el('div', {}, medidor, el('small', {}, 'L  R'), el('span', { className: 'lim' }, limitando, 'LIMIT')), master.raiz))));

  const raiz = el('div', {}, mesa,
    el('p', { className: 'nota' }, 'Toque num conector para acionar a entrada. O volume dos efeitos fica no canal 5 (CARRETA). Arraste as barras de cima para os lados e as de volume para cima ou para baixo; dois toques voltam ao padrão.'),
    painelMicrofone(),
    el('div', { className: 'decks' }, painelDeck('A'), painelDeck('B')));

  const amostras = new Float32Array(1024);
  const picoDb = (a?: AnalyserNode) => {
    if (!a) return -120;
    a.getFloatTimeDomainData(amostras);
    let pico = 0;
    for (const v of amostras) pico = Math.max(pico, Math.abs(v));
    return 20 * Math.log10(pico || 1e-6);
  };
  const semMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pulso = criarPulso();
  const espectro = new Uint8Array(4096);
  let antes = 0;
  let parado = 10;
  const quadro = (agora = 0) => {
    requestAnimationFrame(quadro);
    if (raiz.parentElement?.hidden) return;
    marca.textContent = dados.visual.nome;
    energia.classList.toggle('acesa', motor.ctx?.state === 'running');
    const v = dados.visual;
    mesa.classList.toggle('branca', v.corMesa === 'branca');
    mesa.dataset.luz = v.luzMesa;
    mesa.style.setProperty('--giro', semMovimento ? '0' : String(Math.round(agora / 25) % 360));
    for (const c of canais) {
      const d = picoDb(motor.medidor(c.id));
      c.sinal.classList.toggle('acesa', d > -40);
      c.clip.classList.toggle('acesa', d > -1);
    }

    // a luz sobe pelos botões com a batida, nos seis canais juntos
    let forca = 0;
    if (motor.analisador) {
      const an = motor.analisador;
      an.getByteFrequencyData(espectro);
      const hz = an.context.sampleRate / an.fftSize;
      const ini = Math.max(1, Math.round(40 / hz)), fim = Math.round(160 / hz);
      let grave = 0, geral = 0;
      for (let i = ini; i <= fim; i++) grave = Math.max(grave, espectro[i]);
      for (let i = fim; i < espectro.length; i += 8) geral = Math.max(geral, espectro[i]);
      forca = Math.max(grave, geral * 0.8) / 255;
    }
    const dt = Math.min(0.1, (agora - antes) / 1000);
    antes = agora;
    const nivel = pulso(forca, dt);
    // sem som, uma onda lenta mostra que a mesa está ligada
    parado = forca < 0.05 ? parado + dt : 0;
    const altura = parado > 1.5 ? (semMovimento ? 0 : ((agora / 1800) % 1) * 7) : nivel * 5;
    canais.forEach((c) => {
      const mudo = motor.controles[c.id].mudo;
      c.coluna.forEach((k, i) => k.classList.toggle('aceso', !mudo && altura >= 4.5 - i));
    });
    mesa.style.setProperty('--brilho', (0.2 + 0.8 * (parado > 1.5 ? 0.25 : nivel)).toFixed(2));

    const deck = motor.decks[ativo];
    const tocando = !deck.audio.paused;
    const texto = tocando ? `${ativo} ${tempo(deck.audio.currentTime)}`
      : motor.sireneLigada ? 'POLICIA' : motor.micLigado ? 'MIC' : motor.onlineLigado ? 'OnLInE' : deck.nome ? `${ativo} PAUSA` : '----';
    if (visor.textContent !== texto) visor.textContent = texto;
    tocarPausar.textContent = tocando ? '⏸' : '▶';
    colunas.forEach((coluna, i) => {
      const d = picoDb(motor.saidaLR?.[i]);
      coluna.forEach((luz, j) => luz.classList.toggle('acesa', d > SEGMENTOS[j]));
    });
    limitando.classList.toggle('acesa', motor.reducao < 0.98);
    grave.definir(dados.eq.grave);
  };
  quadro();
  return raiz;
}
