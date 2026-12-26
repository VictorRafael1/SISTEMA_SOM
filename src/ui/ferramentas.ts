import { motor } from '../audio/engine';
import { desenharBandas, niveisPorBanda } from '../audio/analyzer';
import { correnteBateria, impedancia, tensaoRms } from './calculos';
import { avisar, botao, cartao, el, linha } from './dom';

/** Analisador do ambiente, compartilhado com os LEDs. */
export const ambiente: { analisador?: AnalyserNode } = {};

const numero = (rotulo: string, valor: number) => {
  const i = el('input', { type: 'number', value: String(valor), min: '0', inputMode: 'decimal' });
  return { raiz: el('label', { className: 'campo' }, rotulo, i), i, get v() { return Math.max(0, Number(i.value) || 0); } };
};

export function telaFerramentas() {
  const freq = numero('Frequência do tom (Hz)', 60);
  const testes = linha(
    botao('Ruído rosa', () => motor.teste('ruido')),
    botao('Tocar tom', () => motor.teste(Math.min(20000, Math.max(20, freq.v)))),
    botao('Parar', () => motor.teste(null), 'ativo'));

  const tela = el('canvas', { className: 'espectro alto' });
  let parar: (() => void) | undefined;
  const medir = botao('Medir pelo microfone', async () => {
    if (parar) {
      parar();
      parar = undefined;
      ambiente.analisador = undefined;
    } else {
      try {
        const m = await motor.ouvirAmbiente();
        parar = m.parar;
        ambiente.analisador = m.analisador;
      } catch {
        return avisar('Não foi possível usar o microfone. Verifique a permissão.');
      }
    }
    medir.textContent = parar ? 'Parar medição' : 'Medir pelo microfone';
    medir.classList.toggle('ativo', !!parar);
  });
  setInterval(() => {
    if (ambiente.analisador && tela.clientWidth) desenharBandas(tela, niveisPorBanda(ambiente.analisador));
  }, 100);

  const ohms = numero('Ohms de cada falante', 8);
  const serie = numero('Ligados em série', 1);
  const paralelo = numero('Grupos em paralelo', 2);
  const watts = numero('Potência RMS total (W)', 1000);
  const resultado = el('p', { className: 'resultado' });
  const calcular = () => {
    const z = impedancia(ohms.v, serie.v || 1, paralelo.v || 1);
    resultado.textContent = `Impedância final: ${z.toFixed(2)} Ω · Tensão RMS no amplificador: ${tensaoRms(watts.v, z).toFixed(1)} V · Consumo estimado em 12,6 V: ${correnteBateria(watts.v).toFixed(0)} A em potência máxima`;
  };
  [ohms, serie, paralelo, watts].forEach((c) => (c.i.oninput = calcular));
  calcular();

  return el('div', {},
    cartao('Sinais de teste', el('p', { className: 'nota' }, 'O sinal passa pelo equalizador. Comece com o Master baixo: tom contínuo alto queima falante.'), freq.raiz, testes),
    cartao('Analisador do ambiente', tela, medir,
      el('p', { className: 'nota' }, 'Toque o ruído rosa, fique a alguns metros do paredão e ajuste o EQ até suavizar os picos. O microfone do celular é fraco no grave extremo: use como guia, não como medida exata.')),
    cartao('Calculadora de falantes e bateria', ohms.raiz, serie.raiz, paralelo.raiz, watts.raiz, resultado));
}
