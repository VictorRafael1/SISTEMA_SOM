import { motor } from '../audio/engine';
import { dados } from '../storage/settings';
import { ambiente } from './ferramentas';
import { el } from './dom';

const TOTAL = 24;

/** Faixa de LEDs e strobo que acompanham o grave. */
export function iniciarLeds(topo: HTMLElement) {
  const faixa = el('div', { className: 'leds' }, ...Array.from({ length: TOTAL }, () => el('i')));
  topo.append(faixa);
  const strobo = document.getElementById('strobo')!;
  const bins = new Uint8Array(4096);
  let ultimoFlash = 0;
  let media = 0;

  const quadro = (agora: number) => {
    requestAnimationFrame(quadro);
    const v = dados.visual;
    faixa.hidden = !v.leds;
    const an = ambiente.analisador ?? motor.analisador;
    let grave = 0;
    if (an) {
      an.getByteFrequencyData(bins);
      const hz = an.context.sampleRate / an.fftSize;
      const ini = Math.max(1, Math.round(40 / hz)), fim = Math.round(150 / hz);
      for (let i = ini; i <= fim; i++) grave += bins[i];
      grave /= (fim - ini + 1) * 255;
    }
    if (v.leds) {
      Array.from(faixa.children as HTMLCollectionOf<HTMLElement>).forEach((led, i) => {
        // distância do centro, para abrir do meio para as pontas
        const d = Math.abs(i - (TOTAL - 1) / 2) / (TOTAL / 2);
        if (v.estiloLed === 'vu') {
          led.style.background = d < 0.6 ? 'var(--cor)' : d < 0.8 ? '#ffb000' : '#ff3b30';
          led.style.opacity = grave > d * 0.95 ? '1' : '0.12';
        } else if (v.estiloLed === 'arcoiris') {
          led.style.background = `hsl(${(i * 15 + agora / 20) % 360} 100% 55%)`;
          led.style.opacity = String(0.15 + grave * 0.85);
        } else {
          led.style.background = 'var(--cor)';
          led.style.opacity = String(0.1 + grave ** 2 * 0.9);
        }
      });
    }
    // no máximo 3 flashes por segundo
    if (v.strobo && grave > 0.55 && grave > media * 1.15 && agora - ultimoFlash > 340) {
      ultimoFlash = agora;
      strobo.animate([{ opacity: 0.55 }, { opacity: 0 }], 120);
    }
    media = media * 0.9 + grave * 0.1;
  };
  requestAnimationFrame(quadro);
}
