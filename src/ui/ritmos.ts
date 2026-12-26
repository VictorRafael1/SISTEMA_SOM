import { motor } from '../audio/engine';
import { banda, carregarSons } from '../audio/banda';
import { ESTILOS, TONS } from '../audio/estilos';
import type { Peca } from '../audio/estilos';
import { avisar, botao, cartao, el, linha } from './dom';
import { fader } from './fader';
import { telaLoops } from './loops';
import { telaPalco } from './palco';

const PADS: [string, Peca, string][] = [
  ['👏 Palmas', 'palma', 'x'], ['Zabumba', 'zabumba', 'X'], ['Triângulo', 'triangulo', 'o'], ['Surdo', 'surdo', 'X'],
  ['Timbal', 'timbal', 'X'], ['Caixa', 'caixa', 'X'], ['Agogô', 'agogo', 'x'], ['Prato', 'prato', 'X'],
];

export function telaRitmos() {
  const luzes = Array.from({ length: 4 }, () => el('i'));
  const marcarPasso = (passo: number) => luzes.forEach((l, i) => l.classList.toggle('acesa', passo >= 0 && Math.floor(passo / 4) === i));
  banda.aoAndar(marcarPasso);

  async function preparar() {
    await motor.iniciar();
    try {
      await carregarSons(motor.ctx!);
      return true;
    } catch {
      avisar('Não consegui carregar os sons. Confira a internet e tente de novo.');
      return false;
    }
  }

  const meus = telaLoops(() => {
    if (!banda.tocando) return;
    banda.parar();
    pintar();
  });

  const abrirPalco = telaPalco(meus.controle);

  async function ligar() {
    iniciar.textContent = 'Carregando…';
    iniciar.disabled = true;
    const pronto = await preparar();
    iniciar.disabled = false;
    if (!pronto) return pintar();
    meus.parar();
    if (banda.tocando) banda.parar();
    else banda.iniciar(motor.ctx!, motor.entradaRitmo);
    motor.ritmoTocando = banda.tocando;
    pintar();
  }
  const iniciar = botao('▶ Iniciar', ligar, 'grande');

  const bpm = fader({ rotulo: 'Velocidade', min: 50, max: 200, passo: 1, valor: banda.bpm, horizontal: true,
    formato: (v) => v + ' BPM', aoMudar: (v) => (banda.bpm = v) });
  bpm.raiz.querySelector('.trilho')!.addEventListener('dblclick', () => { banda.bpm = ESTILOS[banda.estilo].bpm; bpm.definir(banda.bpm); });

  const estilos = Object.entries(ESTILOS).map(([nome, e]) => botao(nome, () => {
    banda.estilo = nome;
    banda.bpm = e.bpm;
    bpm.definir(e.bpm);
    pintar();
  }));
  const variacoes = (['A', 'B'] as const).map((v) => botao('Variação ' + v, () => { banda.variacao = v; pintar(); }));
  const tons = TONS.map((nome, i) => botao(nome, () => { banda.tom = i; pintar(); }));
  const modos = [false, true].map((menor) => botao(menor ? 'Menor' : 'Maior', () => { banda.menor = menor; pintar(); }));

  function pintar() {
    const marcar = (b: HTMLElement, ativo: boolean) => { b.classList.toggle('ativo', ativo); b.setAttribute('aria-pressed', String(ativo)); };
    iniciar.textContent = banda.tocando ? '⏹ Parar' : '▶ Iniciar';
    Object.keys(ESTILOS).forEach((n, i) => marcar(estilos[i], n === banda.estilo));
    variacoes.forEach((b, i) => marcar(b, banda.variacao === (i ? 'B' : 'A')));
    tons.forEach((b, i) => marcar(b, banda.tom === i));
    modos.forEach((b, i) => marcar(b, banda.menor === !!i));
  }
  pintar();

  const volume = (rotulo: string, chave: keyof typeof banda.volumes) =>
    fader({ rotulo, min: 0, max: 1, passo: 0.01, valor: banda.volumes[chave], horizontal: true,
      formato: (v) => Math.round(v * 100) + '%', aoMudar: (v) => { banda.volumes[chave] = v; banda.ajustarVolumes(); } }).raiz;

  const pads = PADS.map(([nome, peca, marca]) => {
    const b = el('button', { type: 'button', textContent: nome });
    // pointerdown: o som sai no toque, sem esperar soltar o dedo
    const tocar = async () => {
      if (!(await preparar())) return;
      banda.preparar(motor.ctx!, motor.entradaRitmo).percussao(peca, motor.ctx!.currentTime + 0.005, marca);
    };
    b.onpointerdown = () => void tocar();
    b.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) void tocar(); };
    return b;
  });

  return el('div', {},
    botao('🎹 Abrir modo palco (base + teclado + viradas)', abrirPalco, 'ativo grande'),
    meus.raiz,
    cartao('Estilo', el('div', { className: 'grade tres' }, ...estilos)),
    cartao('Ritmo', el('div', { className: 'tempos' }, ...luzes),
      linha(iniciar, botao('Virada', () => banda.pedirVirada())), linha(...variacoes), bpm.raiz),
    cartao('Tom do acompanhamento', el('div', { className: 'grade seis' }, ...tons), linha(...modos),
      el('p', { className: 'nota' }, 'Toque o tom enquanto a música anda, como no teclado. O baixo e os acordes acompanham.')),
    cartao('Volumes', volume('Bateria', 'bateria'), volume('Baixo', 'baixo'), volume('Acordes', 'acordes')),
    cartao('Pads', el('div', { className: 'grade quatro pads' }, ...pads)));
}
