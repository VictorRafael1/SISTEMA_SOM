/** Frequências ISO das 31 bandas (1/3 de oitava). */
export const BANDAS = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000];

export interface AjusteEq {
  bandas: number[];
  subsonico: number; // Hz, passa-alta geral
  passaBaixa: number; // Hz
  corte1: number; // Hz, grave | médio
  corte2: number; // Hz, médio | corneta
  grave: number; // dB
  medio: number;
  corneta: number;
  teto: number; // dBFS do limitador
  modoDividido: boolean; // L = grave, R = médio + corneta
}

/** Interpola pontos [Hz, dB] em escala logarítmica para as 31 bandas. */
export function curva(pontos: [number, number][]): number[] {
  return BANDAS.map((f) => {
    if (f <= pontos[0][0]) return pontos[0][1];
    for (let i = 1; i < pontos.length; i++) {
      const [f0, g0] = pontos[i - 1];
      const [f1, g1] = pontos[i];
      if (f <= f1) return Math.round((g0 + ((g1 - g0) * Math.log(f / f0)) / Math.log(f1 / f0)) * 2) / 2;
    }
    return pontos[pontos.length - 1][1];
  });
}

const base: AjusteEq = {
  bandas: BANDAS.map(() => 0), subsonico: 30, passaBaixa: 20000, corte1: 150, corte2: 3000,
  grave: 0, medio: 0, corneta: 0, teto: -1, modoDividido: false,
};

const preset = (p: Partial<AjusteEq>): AjusteEq => ({ ...base, ...p });

export const PRESETS: Record<string, AjusteEq> = {
  'Plano': preset({ subsonico: 20 }),
  'Grave forte': preset({ subsonico: 35, grave: 2, bandas: curva([[20, -3], [40, 3], [63, 6], [100, 4], [200, 0], [400, -2], [1000, 0], [4000, 1], [10000, 2], [20000, 0]]) }),
  'Voz / Locução': preset({ subsonico: 90, passaBaixa: 16000, bandas: curva([[20, -12], [80, -8], [160, -2], [315, -3], [800, 0], [2500, 4], [5000, 3], [8000, 0], [20000, -4]]) }),
  'Forró / Piseiro': preset({ subsonico: 35, grave: 1, corneta: 1, bandas: curva([[20, -4], [50, 2], [80, 5], [160, 1], [400, -2], [1250, 1], [3150, 2], [8000, 3], [20000, 0]]) }),
  'Funk': preset({ subsonico: 32, grave: 3, bandas: curva([[20, -2], [40, 5], [63, 6], [125, 2], [315, -3], [800, -1], [2500, 2], [6300, 3], [20000, 0]]) }),
  'Sertanejo': preset({ subsonico: 35, medio: 1, bandas: curva([[20, -4], [63, 3], [125, 2], [315, -1], [1000, 1], [2500, 2], [8000, 2], [20000, 0]]) }),
};

export const copiar = (a: AjusteEq): AjusteEq => ({ ...a, bandas: [...a.bandas] });

/** Valida um ajuste vindo do armazenamento ou de um backup. */
export function normalizar(a: unknown): AjusteEq {
  const x = (a && typeof a === 'object' ? a : {}) as Partial<AjusteEq>;
  const num = (v: unknown, min: number, max: number, padrao: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : padrao;
  return {
    bandas: BANDAS.map((_, i) => num(x.bandas?.[i], -12, 12, 0)),
    subsonico: num(x.subsonico, 20, 120, base.subsonico),
    passaBaixa: num(x.passaBaixa, 3000, 20000, base.passaBaixa),
    corte1: num(x.corte1, 60, 500, base.corte1),
    corte2: num(x.corte2, 1000, 8000, base.corte2),
    grave: num(x.grave, -24, 6, 0),
    medio: num(x.medio, -24, 6, 0),
    corneta: num(x.corneta, -24, 6, 0),
    teto: num(x.teto, -18, 0, base.teto),
    modoDividido: x.modoDividido === true,
  };
}
