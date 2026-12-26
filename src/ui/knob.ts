import { el } from './dom';

export interface OpcoesKnob {
  rotulo: string; cor: 'vermelho' | 'azul' | 'branco'; min: number; max: number; passo: number; valor: number; neutro: number;
  formato: (v: number) => string; aoMudar: (v: number) => void;
}

/** Botão giratório: arraste para cima/direita para aumentar; dois toques voltam ao neutro. */
export function knob(o: OpcoesKnob) {
  const bolha = el('output');
  const capa = el('i');
  const raiz = el('div', { className: 'knob ' + o.cor, tabIndex: 0, role: 'slider', 'aria-label': o.rotulo, 'aria-valuemin': o.min, 'aria-valuemax': o.max }, capa, bolha);
  let valor = o.valor;
  const pintar = () => {
    capa.style.rotate = -135 + ((valor - o.min) / (o.max - o.min)) * 270 + 'deg';
    bolha.textContent = o.formato(valor);
    raiz.setAttribute('aria-valuenow', String(valor));
    raiz.setAttribute('aria-valuetext', bolha.textContent);
  };
  const definir = (v: number, avisar = false) => {
    const n = Number(Math.min(o.max, Math.max(o.min, Math.round(v / o.passo) * o.passo)).toFixed(3));
    if (n === valor) return;
    valor = n;
    pintar();
    if (avisar) o.aoMudar(valor);
  };

  let inicio = { x: 0, y: 0, v: 0 };
  let ultimo = 0;
  raiz.addEventListener('pointerdown', (e) => {
    raiz.setPointerCapture(e.pointerId);
    if (e.timeStamp - ultimo < 300) definir(o.neutro, true);
    ultimo = e.timeStamp;
    inicio = { x: e.clientX, y: e.clientY, v: valor };
  });
  raiz.addEventListener('pointermove', (e) => {
    if (!raiz.hasPointerCapture(e.pointerId)) return;
    const d = inicio.y - e.clientY + (e.clientX - inicio.x);
    if (Math.abs(d) > 3) definir(inicio.v + (d / 150) * (o.max - o.min), true);
  });
  raiz.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
    if (d) { e.preventDefault(); definir(valor + d * o.passo, true); }
  });
  pintar();
  return Object.assign(raiz, { definir: (v: number) => definir(v) });
}
