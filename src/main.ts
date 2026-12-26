import './ui/styles.css';
import { motor } from './audio/engine';
import { aplicarVisual, telaVisual } from './ui/visual';
import { telaDicas } from './ui/dicas';
import { telaEqualizador } from './ui/equalizador';
import { telaFerramentas } from './ui/ferramentas';
import { iniciarLeds } from './ui/leds';
import { telaMesa } from './ui/mesa';
import { telaMusicas } from './ui/musicas';
import { telaOnline } from './ui/online';
import { telaRitmos } from './ui/ritmos';
import { botao, el } from './ui/dom';

const topo = document.getElementById('topo')!;
topo.append(el('div', { className: 'marca' }, el('img', { id: 'logo', alt: '', hidden: true }), el('h1', { id: 'nome' })));

const equalizador = telaEqualizador();
const telas: [string, string, HTMLElement][] = [
  ['🎚️', 'Mesa', telaMesa()],
  ['📊', 'EQ', equalizador.raiz],
  ['🥁', 'Ritmos', telaRitmos()],
  ['🎵', 'Músicas', telaMusicas()],
  ['🌐', 'Online', telaOnline()],
  ['🧰', 'Testes', telaFerramentas()],
  ['🎨', 'Visual', telaVisual(equalizador.atualizar)],
  ['💡', 'Dicas', telaDicas()],
];

// as telas ficam montadas para os players continuarem tocando ao trocar de aba
const palco = document.getElementById('telas')!;
const abas = document.getElementById('abas')!;
const caixas = telas.map(([, , t]) => el('div', { className: 'tela' }, t));
palco.append(...caixas);
const botoes = telas.map(([icone, nome], i) => {
  const b = botao('', () => abrir(i));
  b.append(el('span', {}, icone), nome);
  return b;
});
abas.append(...botoes);

function abrir(i: number) {
  caixas.forEach((c, j) => (c.hidden = i !== j));
  botoes.forEach((b, j) => b.classList.toggle('ativo', i === j));
  window.scrollTo(0, 0);
}
abrir(0);
aplicarVisual();
iniciarLeds(topo);

// o navegador só libera o áudio depois de um toque
addEventListener('pointerdown', () => void motor.iniciar());

// mantém a tela acesa enquanto toca
let trava: WakeLockSentinel | null = null;
setInterval(async () => {
  if (document.visibilityState !== 'visible') return;
  if (motor.tocando && (!trava || trava.released)) trava = await navigator.wakeLock?.request('screen').catch(() => null) ?? null;
  else if (!motor.tocando && trava && !trava.released) await trava.release();
}, 2000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && motor.ctx && motor.ctx.state !== 'running') void motor.ctx.resume();
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js');
