import { motor } from '../audio/engine';
import { banda, carregarSons, type Instrumentos } from '../audio/banda';
import { TONS } from '../audio/estilos';
import type { telaLoops } from './loops';
import { avisar, botao, el } from './dom';

type Loops = ReturnType<typeof telaLoops>['controle'];
type Timbre = 'sanfona' | 'violao' | 'baixo';

const BRANCAS = [0, 2, 4, 5, 7, 9, 11];
const TECLAS = 15; // duas oitavas e o Dó de cima

/** Tela cheia no estilo de teclado arranjador: base em repetição, viradas e teclado para tocar por cima. */
export function telaPalco(loops: Loops) {
  let timbre: Timbre = 'sanfona';
  let oitava = 0;

  async function instrumentos(): Promise<Instrumentos | undefined> {
    await motor.iniciar();
    try { await carregarSons(motor.ctx!); } catch { avisar('Não consegui carregar os sons'); return; }
    return banda.preparar(motor.ctx!, motor.entradaRitmo);
  }

  /** Quatro batidas de chimbal antes de a base entrar. Devolve o tempo da contagem. */
  const contagem = (inst: Instrumentos) => (bpm: number) => {
    const tempo = 60 / bpm;
    for (let i = 0; i < 4; i++) inst.percussao('chimbal', motor.ctx!.currentTime + i * tempo, 'X');
    return 4 * tempo;
  };

  async function iniciar(comEntrada: boolean) {
    const l = loops.atual ?? loops.loops[0];
    if (!l) return avisar('Importe um loop em "Meus loops" primeiro');
    const inst = await instrumentos();
    if (comEntrada && !l.bpm) avisar('Informe o BPM do loop para ter a contagem de entrada');
    await loops.tocar(l, comEntrada && inst ? contagem(inst) : undefined);
  }

  const bases = el('div', { className: 'linha quebra' });
  const principal = botao('▶ Iniciar', () => (loops.tocando ? loops.parar() : iniciar(false)), 'grande');
  const viradas = [1, 2, 3].map((n) => botao('Virada ' + n, () => loops.virar(n), 'grande'));

  const andamento = el('b');
  function pintar() {
    andamento.textContent = loops.bpm ? loops.bpm + ' BPM' : '-- BPM';
    bases.replaceChildren(...loops.loops.map((l) => botao(l.nome, () => (loops.tocando ? loops.tocar(l) : loops.tocar(l).then(loops.parar)), loops.atual?.id === l.id ? 'ativo' : '')));
    if (!loops.loops.length) bases.append(el('p', { className: 'nota' }, 'Nenhuma base ainda. Importe um loop em "Meus loops".'));
    principal.textContent = loops.tocando ? '⏹ Parar' : '▶ Iniciar';
    viradas.forEach((b) => b.classList.toggle('ativo', loops.virando));
  }
  loops.aoMudar(pintar);

  // teclado: cada dedo segura a sua nota
  const soltar = new Map<string, () => void>();
  const fim = (chave: string, tecla: HTMLElement) => {
    soltar.get(chave)?.();
    soltar.delete(chave);
    tecla.classList.remove('apertada');
  };
  function criarTecla(semitom: number, classe: string) {
    const tecla = el('button', { type: 'button', className: classe, ariaLabel: 'Nota ' + TONS[semitom % 12] + ' ' + (Math.floor(semitom / 12) + 1) });
    const tocar = async (chave: string) => {
      tecla.classList.add('apertada');
      let solta = false;
      soltar.set(chave, () => (solta = true));
      const inst = await instrumentos();
      if (!inst || solta) return;
      const base = timbre === 'baixo' ? 65.41 : 261.63;
      soltar.set(chave, inst.tecla(timbre, base * 2 ** (oitava + semitom / 12)));
    };
    tecla.onpointerdown = (e) => { e.preventDefault(); tecla.setPointerCapture(e.pointerId); void tocar('p' + e.pointerId); };
    tecla.onpointerup = tecla.onpointercancel = (e) => fim('p' + e.pointerId, tecla);
    tecla.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) void tocar('k' + semitom); };
    tecla.onkeyup = () => fim('k' + semitom, tecla);
    tecla.oncontextmenu = (e) => e.preventDefault();
    return tecla;
  }
  const teclado = el('div', { className: 'teclado' }, ...Array.from({ length: TECLAS }, (_, i) => {
    const semitom = Math.floor(i / 7) * 12 + BRANCAS[i % 7];
    const coluna = el('div', { className: 'coluna' }, criarTecla(semitom, 'branca'));
    if (i < TECLAS - 1 && ![2, 6].includes(i % 7)) coluna.append(criarTecla(semitom + 1, 'preta'));
    return coluna;
  }));

  const timbres = ([['sanfona', 'Sanfona'], ['violao', 'Violão'], ['baixo', 'Baixo']] as [Timbre, string][]).map(([id, nome]) => {
    const b = botao(nome, () => { timbre = id; timbres.forEach((x) => x.classList.toggle('ativo', x === b)); }, id === timbre ? 'ativo' : '');
    return b;
  });
  const nivel = el('b', {}, '0');
  const mudarOitava = (d: number) => { oitava = Math.max(-1, Math.min(1, oitava + d)); nivel.textContent = (oitava > 0 ? '+' : '') + oitava; };

  const pads = ([['Palmas', 'palma'], ['Zabumba', 'zabumba'], ['Caixa', 'caixa'], ['Triângulo', 'triangulo'], ['Agogô', 'agogo'], ['Prato', 'prato']] as const).map(([nome, peca]) => {
    const b = el('button', { type: 'button', textContent: nome });
    const bater = async () => (await instrumentos())?.percussao(peca, motor.ctx!.currentTime + 0.005, 'X');
    b.onpointerdown = () => void bater();
    b.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) void bater(); };
    return b;
  });

  const raiz: HTMLDivElement = el('div', { className: 'palco', hidden: true, role: 'dialog', ariaLabel: 'Modo palco' },
    el('div', { className: 'linha topo-palco' }, el('h2', {}, '🎹 Modo palco'), botao('Fechar', () => (raiz.hidden = true))),
    bases,
    el('div', { className: 'grade tres' }, botao('⏱ Entrada', () => iniciar(true), 'grande'), principal, botao('⏹ Final', () => loops.virar(1, true), 'grande')),
    el('div', { className: 'grade tres' }, ...viradas),
    el('div', { className: 'linha' }, botao('BPM −', () => loops.mudarBpm(-1)), andamento, botao('BPM +', () => loops.mudarBpm(1))),
    el('div', { className: 'grade tres pads' }, ...pads),
    el('div', { className: 'linha quebra' }, ...timbres, botao('Oitava −', () => mudarOitava(-1)), nivel, botao('Oitava +', () => mudarOitava(1))),
    teclado);
  document.body.append(raiz);
  pintar();

  return () => {
    raiz.hidden = false;
    pintar();
    void instrumentos(); // já deixa os sons prontos
  };
}
