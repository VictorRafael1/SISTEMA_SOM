import { el } from './dom';

export interface OpcoesFader {
  rotulo: string; min: number; max: number; passo: number; valor: number; neutro?: number;
  horizontal?: boolean;
  /** Não muda no primeiro toque, para dar para rolar a tela por cima do controle. */
  seguro?: boolean; formato?: (v: number) => string; aoMudar: (v: number) => void;
}

/** Controle deslizante próprio para toque. Toque duplo volta ao neutro. */
export function fader(o: OpcoesFader) {
  const formato = o.formato ?? ((v) => String(v));
  const pino = el('i');
  const trilho = el('div', { className: 'trilho', tabIndex: 0, role: 'slider', 'aria-label': o.rotulo, 'aria-valuemin': o.min, 'aria-valuemax': o.max }, pino);
  const visor = el('output');
  const raiz = el('div', { className: 'fader' + (o.horizontal ? ' h' : '') }, visor, trilho, el('span', {}, o.rotulo));
  let valor = o.valor;

  const pintar = () => {
    const p = ((valor - o.min) / (o.max - o.min)) * 100;
    trilho.style.setProperty('--p', p + '%');
    visor.textContent = formato(valor);
    trilho.setAttribute('aria-valuenow', String(valor));
  };
  const definir = (v: number, avisar = true) => {
    const n = Math.min(o.max, Math.max(o.min, Math.round(v / o.passo) * o.passo));
    valor = Number(n.toFixed(3));
    pintar();
    if (avisar) o.aoMudar(valor);
  };
  const doPonteiro = (e: PointerEvent) => {
    const r = trilho.getBoundingClientRect();
    const f = o.horizontal ? (e.clientX - r.left) / r.width : 1 - (e.clientY - r.top) / r.height;
    definir(o.min + f * (o.max - o.min));
  };

  let ultimo = 0;
  let inicioX = 0;
  let arrastando = false;
  trilho.addEventListener('pointerdown', (e) => {
    // impede o navegador de selecionar texto ou arrastar a página no lugar do controle
    if (!o.seguro) e.preventDefault();
    trilho.setPointerCapture(e.pointerId);
    inicioX = e.clientX;
    arrastando = !o.seguro;
    if (e.timeStamp - ultimo < 300) { definir(o.neutro ?? o.valor); arrastando = false; }
    else if (arrastando) doPonteiro(e);
    ultimo = e.timeStamp;
  });
  trilho.addEventListener('pointermove', (e) => {
    if (!trilho.hasPointerCapture(e.pointerId) || e.timeStamp - ultimo <= 40) return;
    arrastando ||= Math.abs(e.clientX - inicioX) > 4;
    if (arrastando) doPonteiro(e);
  });
  // no modo seguro, um toque sem arrastar vale quando o dedo sai
  trilho.addEventListener('pointerup', (e) => {
    if (o.seguro && !arrastando && e.timeStamp - ultimo < 300) doPonteiro(e);
  });
  trilho.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
    if (d) { e.preventDefault(); definir(valor + d * o.passo); }
  });
  pintar();
  return { raiz, definir: (v: number) => definir(v, false) };
}
