/** Efeitos de DJ, calculados na hora: cada um devolve as amostras de um toque só, entre -1 e 1. */

const TAU = 2 * Math.PI;

/** Sorteio com semente fixa, para o efeito sair sempre igual. */
function ruido(semente = 1) {
  let s = semente;
  return () => ((s = (s * 48271) % 2147483647) / 1073741823.5) - 1;
}

/** Monta o som amostra por amostra, com entrada e saída suaves para não estalar. */
function gerar(taxa: number, segundos: number, fn: (t: number) => number) {
  const d = new Float32Array(Math.round(taxa * segundos));
  for (let i = 0; i < d.length; i++) {
    const borda = Math.min(1, i / (taxa * 0.004), (d.length - 1 - i) / (taxa * 0.02));
    d[i] = Math.max(-1, Math.min(1, fn(i / taxa))) * borda;
  }
  return d;
}

/** Oscilador cuja frequência pode mudar a cada amostra. */
function osc(taxa: number) {
  let fase = 0;
  return (hz: number) => Math.sin((fase += (TAU * hz) / taxa));
}

/** Filtro passa-baixa de um polo. */
function abafar(taxa: number) {
  let y = 0;
  return (x: number, hz: number) => (y += (x - y) * (1 - Math.exp((-TAU * hz) / taxa)));
}

export const EFEITOS = {
  /** Três toques de corneta: dois curtos e um longo. */
  Corneta(taxa: number) {
    const toques = [[0, 0.14], [0.2, 0.14], [0.4, 0.9]];
    const vozes = [466, 470, 587, 592].map(() => osc(taxa));
    return gerar(taxa, 1.35, (t) => {
      const toque = toques.find(([ini, dura]) => t >= ini && t < ini + dura);
      const subida = toque ? Math.min(1, 0.9 + (t - toque[0]) * 2) : 1;
      let soma = 0;
      // saturar os senos dá o timbre rasgado da corneta
      [466, 470, 587, 592].forEach((hz, i) => (soma += Math.tanh(4 * vozes[i](hz * subida))));
      return toque ? soma * 0.2 * Math.min(1, (t - toque[0]) / 0.008, (toque[0] + toque[1] - t) / 0.02) : 0;
    });
  },
  /** Vai e volta do disco. */
  Scratch(taxa: number) {
    const sorteio = ruido(7), filtro = abafar(taxa), tom = osc(taxa);
    return gerar(taxa, 0.8, (t) => {
      const giro = Math.sin(TAU * 4 * t + 1.5 * Math.sin(TAU * 1.3 * t));
      const hz = 150 + 1600 * Math.abs(giro);
      return (filtro(sorteio(), hz * 1.5) * 1.4 + tom(hz) * 0.5) * Math.min(1, Math.abs(giro) * 1.8);
    });
  },
  /** Quatro tiros descendo. */
  Laser(taxa: number) {
    const tom = osc(taxa);
    return gerar(taxa, 0.88, (t) => {
      const x = (t % 0.22) / 0.22;
      return tom(180 + 2600 * (1 - x) ** 3) * 0.7 * Math.min(1, x * 30, (1 - x) * 8);
    });
  },
  /** Grave que despenca. */
  Grave(taxa: number) {
    const tom = osc(taxa);
    return gerar(taxa, 1.8, (t) => Math.tanh(2 * tom(38 + 130 * Math.exp(-t * 3))) * 0.9 * Math.exp(-t * 1.3));
  },
  Explosão(taxa: number) {
    const sorteio = ruido(3), filtro = abafar(taxa), tom = osc(taxa);
    return gerar(taxa, 2.2, (t) =>
      (filtro(sorteio(), 120 + 5000 * Math.exp(-t * 5)) * 1.8 + tom(35 + 60 * Math.exp(-t * 6)) * 0.6) * Math.exp(-t * 1.8));
  },
  /** Chiado e tom subindo, para preparar a virada. */
  Subida(taxa: number) {
    const sorteio = ruido(11), filtro = abafar(taxa), tom = osc(taxa);
    return gerar(taxa, 3, (t) => {
      const x = t / 3;
      return (filtro(sorteio(), 200 + 9000 * x * x) * 0.8 + tom(200 + 1400 * x * x) * 0.3) * (0.15 + 0.85 * x);
    });
  },
  /** Apito de juiz, com a bolinha tremendo. */
  Apito(taxa: number) {
    const tom = osc(taxa);
    const toques = [[0, 0.18], [0.26, 0.18], [0.52, 0.6]];
    return gerar(taxa, 1.12, (t) => {
      const toque = toques.find(([ini, dura]) => t >= ini && t < ini + dura);
      const som = tom(2350 + 180 * Math.sin(TAU * 32 * t));
      return toque ? som * 0.6 * Math.min(1, (t - toque[0]) / 0.01, (toque[0] + toque[1] - t) / 0.02) : 0;
    });
  },
  /** Muitas palmas sorteadas no tempo. */
  Aplausos(taxa: number) {
    const duracao = 3;
    const d = new Float32Array(taxa * duracao);
    const sorteio = ruido(5);
    const entre = () => (sorteio() + 1) / 2;
    for (let palma = 0; palma < 700; palma++) {
      const ini = Math.floor(entre() * (d.length - taxa * 0.03));
      const forca = 0.1 + 0.2 * entre(), filtro = abafar(taxa), grave = abafar(taxa), corte = 1500 + 2500 * entre();
      for (let i = 0; i < taxa * 0.03; i++) {
        const x = filtro(sorteio(), corte);
        d[ini + i] += (x - grave(x, 600)) * forca * Math.exp((-i / taxa) * 220);
      }
    }
    return gerar(taxa, duracao, (t) => d[Math.floor(t * taxa)] * Math.min(1, t / 0.4, (duracao - t) / 0.8));
  },
} satisfies Record<string, (taxa: number) => Float32Array>;

export type Efeito = keyof typeof EFEITOS;
