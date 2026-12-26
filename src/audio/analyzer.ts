import { BANDAS } from './presets';

/** Nível (dB) de cada uma das 31 bandas a partir do analisador. */
export function niveisPorBanda(an: AnalyserNode): number[] {
  const dados = new Float32Array(an.frequencyBinCount);
  an.getFloatFrequencyData(dados);
  const hz = an.context.sampleRate / an.fftSize;
  return BANDAS.map((f) => {
    const ini = Math.max(1, Math.floor((f * 2 ** (-1 / 6)) / hz));
    const fim = Math.min(dados.length - 1, Math.max(ini, Math.ceil((f * 2 ** (1 / 6)) / hz)));
    let soma = 0;
    for (let i = ini; i <= fim; i++) soma += 10 ** (dados[i] / 10);
    return soma > 0 ? 10 * Math.log10(soma) : -120;
  });
}

export function desenharBandas(canvas: HTMLCanvasElement, niveis: number[]): void {
  const w = (canvas.width = canvas.clientWidth * devicePixelRatio);
  const h = (canvas.height = canvas.clientHeight * devicePixelRatio);
  const g = canvas.getContext('2d');
  if (!g || !w) return;
  const largura = w / niveis.length;
  g.fillStyle = getComputedStyle(canvas).getPropertyValue('--cor') || '#00e5a0';
  niveis.forEach((n, i) => {
    const v = Math.max(0, Math.min(1, (n + 90) / 80));
    g.fillRect(i * largura + 1, h - v * h, largura - 2, v * h);
  });
}
