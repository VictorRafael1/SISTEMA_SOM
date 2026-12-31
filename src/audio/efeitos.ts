/** Efeitos de DJ, calculados na hora: cada um devolve um toque em estéreo [esquerda, direita], entre -1 e 1. */

export type Som = [Float32Array, Float32Array];

const TAU = 2 * Math.PI;

/** Sorteio com semente fixa, para o efeito sair sempre igual. */
function ruido(semente = 1) {
  let s = semente;
  return () => ((s = (s * 48271) % 2147483647) / 1073741823.5) - 1;
}

function mono(taxa: number, segundos: number, fn: (t: number) => number) {
  const d = new Float32Array(Math.round(taxa * segundos));
  for (let i = 0; i < d.length; i++) d[i] = fn(i / taxa);
  return d;
}

/** Oscilador cuja frequência pode mudar a cada amostra. */
function seno(taxa: number) {
  let fase = 0;
  return (hz: number) => Math.sin((fase += (TAU * hz) / taxa));
}

/** Dente de serra com as quinas arredondadas, para não chiar no agudo. */
function serra(taxa: number, inicio = 0) {
  let fase = inicio;
  return (hz: number) => {
    const passo = hz / taxa;
    fase = (fase + passo) % 1;
    let v = 2 * fase - 1;
    if (fase < passo) { const x = fase / passo; v -= x + x - x * x - 1; }
    else if (fase > 1 - passo) { const x = (fase - 1) / passo; v -= x * x + x + x + 1; }
    return v;
  };
}

/** Filtro ressonante: devolve as saídas grave, de faixa e aguda. */
function filtro(taxa: number, q = 0.7) {
  let a = 0, b = 0;
  return (x: number, hz: number) => {
    const g = Math.tan((Math.PI * Math.min(hz, taxa * 0.45)) / taxa);
    const agudo = (x - (1 / q + g) * a - b) / (1 + g / q + g * g);
    const faixa = g * agudo + a;
    a = g * agudo + faixa;
    const grave = g * faixa + b;
    b = g * faixa + grave;
    return { grave, faixa, agudo };
  };
}

/** Janela de um toque: 0 fora dele, com ataque e soltura curtos. */
const porta = (t: number, ini: number, dura: number, ataque = 0.004, soltura = 0.025) =>
  t < ini || t > ini + dura ? 0 : Math.min(1, (t - ini) / ataque, (ini + dura - t) / soltura);

/** Saturação: engrossa o som e deixa mais alto sem estourar. */
const saturar = (x: number, forca: number) => Math.tanh(x * forca) / Math.tanh(forca);

interface Espaco { cauda?: number; sala?: number; eco?: [atraso: number, volta: number] }

/** Põe eco e reverberação (diferente em cada lado) e leva o pico ao máximo. */
function finalizar(taxa: number, seco: Float32Array, { cauda = 0.6, sala = 0.25, eco }: Espaco = {}): Som {
  const total = seco.length + Math.round(cauda * taxa);
  const base = new Float32Array(total);
  base.set(seco);
  if (eco) {
    const atraso = Math.round(eco[0] * taxa);
    const repetido = new Float32Array(total);
    const corte = filtro(taxa);
    for (let i = atraso; i < total; i++) repetido[i] = corte(base[i - atraso] + repetido[i - atraso], 3500).grave * eco[1];
    for (let i = 0; i < total; i++) base[i] += repetido[i];
  }
  const lados = [0, 23].map((abre) => {
    const molhado = new Float32Array(total);
    // quatro pentes em paralelo e dois passa-tudo em série (reverberação de Schroeder)
    for (const ms of [29.7, 37.1, 41.1, 43.7]) {
      const n = Math.round(((ms + abre / 20) * taxa) / 1000);
      const linha = new Float32Array(n);
      let amortecido = 0;
      for (let i = 0; i < total; i++) {
        const y = linha[i % n];
        amortecido += (y - amortecido) * 0.45;
        linha[i % n] = base[i] + amortecido * 0.82;
        molhado[i] += y / 4;
      }
    }
    for (const ms of [5, 1.7]) {
      const n = Math.round(((ms + abre / 60) * taxa) / 1000);
      const linha = new Float32Array(n);
      for (let i = 0; i < total; i++) {
        const antes = linha[i % n];
        const y = antes - 0.7 * molhado[i];
        linha[i % n] = molhado[i] + 0.7 * y;
        molhado[i] = y;
      }
    }
    for (let i = 0; i < total; i++) molhado[i] = base[i] + molhado[i] * sala;
    return molhado;
  }) as Som;
  let pico = 1e-6;
  for (const d of lados) for (const v of d) pico = Math.max(pico, Math.abs(v));
  for (const d of lados) {
    for (let i = 0; i < total; i++) d[i] *= (0.97 / pico) * Math.min(1, i / (taxa * 0.002), (total - 1 - i) / (taxa * 0.05));
  }
  return lados;
}

export const EFEITOS = {
  /** Corneta de baile: três toques curtos e um longo, com eco. */
  Corneta(taxa: number) {
    const toques = [[0, 0.11], [0.16, 0.11], [0.32, 0.11], [0.48, 0.95]];
    const notas = [233, 466, 470, 554, 587, 593, 932];
    const vozes = notas.map((_, i) => serra(taxa, i / notas.length));
    const corte = filtro(taxa, 1.1);
    const seco = mono(taxa, 1.5, (t) => {
      const toque = toques.find(([ini, dura]) => t >= ini && t < ini + dura);
      if (!toque) return 0;
      // a pressão da buzina: entra acima do tom e assenta logo
      const tom = 1 + 0.06 * Math.exp(-(t - toque[0]) * 45);
      let soma = 0;
      notas.forEach((hz, i) => (soma += vozes[i](hz * tom)));
      return saturar(corte(soma / 3, 4200).grave, 3.5) * porta(t, toque[0], toque[1]);
    });
    return finalizar(taxa, seco, { cauda: 1.2, sala: 0.2, eco: [0.24, 0.35] });
  },
  /** Riscadas no disco: uma voz "ahh" puxada para frente e para trás. */
  Scratch(taxa: number) {
    const voz = serra(taxa), formantes = [filtro(taxa, 6), filtro(taxa, 7), filtro(taxa, 8)];
    const chiado = ruido(7), agulha = filtro(taxa, 0.8);
    // [duração, velocidade]: positivo vai para frente, negativo volta
    const gestos = [[0.11, 1.6], [0.1, -1.4], [0.09, 2], [0.09, -1.8], [0.07, 2.4], [0.07, -2.2], [0.07, 2.6], [0.3, -1.1], [0.32, 1.3]];
    const seco = mono(taxa, gestos.reduce((s, [d]) => s + d, 0), (t) => {
      let ini = 0, i = 0;
      while (i < gestos.length - 1 && t >= ini + gestos[i][0]) ini += gestos[i++][0];
      const [dura, v] = gestos[i];
      const rapidez = Math.abs(v) * Math.sin(Math.PI * Math.min(1, (t - ini) / dura));
      const fonte = voz(150 * rapidez + 1);
      const corpo = formantes[0](fonte, 750 * rapidez + 60).faixa + formantes[1](fonte, 1200 * rapidez + 90).faixa * 0.8
        + formantes[2](fonte, 2700 * rapidez + 120).faixa * 0.6;
      const atrito = agulha(chiado(), 900 + 2500 * rapidez).faixa * 0.35 * rapidez;
      return saturar(corpo * 0.35 + atrito, 2.5) * porta(t, ini, dura, 0.006, 0.012);
    });
    return finalizar(taxa, seco, { cauda: 0.5, sala: 0.15 });
  },
  /** Cinco tiros de raio, com eco. */
  Laser(taxa: number) {
    const tom = seno(taxa), mod = seno(taxa), par = serra(taxa);
    const seco = mono(taxa, 0.9, (t) => {
      const x = (t % 0.18) / 0.18;
      const hz = 120 + 3800 * (1 - x) ** 4;
      return saturar(tom(hz * (1 + 0.5 * mod(hz * 0.5))) * 0.7 + par(hz / 2) * 0.35, 2) * porta(x, 0, 1, 0.02, 0.25);
    });
    return finalizar(taxa, seco, { cauda: 1.1, sala: 0.25, eco: [0.135, 0.5] });
  },
  /** Pancada grave que despenca. */
  Grave(taxa: number) {
    const tom = seno(taxa), oitava = seno(taxa), estalo = ruido(9), corte = filtro(taxa);
    const seco = mono(taxa, 2.4, (t) => {
      const hz = 34 + 70 * Math.exp(-t * 2.2) + 180 * Math.exp(-t * 30);
      // a oitava saturada faz o grave ser ouvido também nas cornetas
      const corpo = saturar(tom(hz) + 0.25 * oitava(hz * 2), 3) * Math.exp(-t * 1.1);
      return corpo + corte(estalo(), 3000).grave * Math.exp(-t * 90);
    });
    return finalizar(taxa, seco, { cauda: 0.4, sala: 0.06 });
  },
  /** Estouro, pancada de sub e uma cauda longa. */
  Explosão(taxa: number) {
    const sorteio = ruido(3), corpo = filtro(taxa, 0.8), brilho = filtro(taxa), sub = seno(taxa), ronco = filtro(taxa, 1.5);
    const seco = mono(taxa, 2.6, (t) => {
      const r = sorteio();
      const estouro = brilho(r, 2500).agudo * Math.exp(-t * 40) * 1.2;
      const massa = corpo(r, 90 + 6000 * Math.exp(-t * 6)).grave * Math.exp(-t * 2) * 2;
      const fundo = sub(30 + 90 * Math.exp(-t * 7)) * Math.exp(-t * 1.8) * 1.3;
      const rolando = ronco(r, 110).grave * (0.6 + 0.4 * Math.sin(TAU * 7 * t)) * Math.exp(-t * 1.2) * 2;
      return saturar(estouro + massa + fundo + rolando, 2.2);
    });
    return finalizar(taxa, seco, { cauda: 1.8, sala: 0.45 });
  },
  /** Sintetizador e chiado subindo, rufo acelerando e a pancada no fim. */
  Subida(taxa: number) {
    const sorteio = ruido(11), passa = filtro(taxa, 2), caixa = filtro(taxa, 1), sub = seno(taxa);
    const desvios = [0.985, 0.995, 1, 1.006, 1.017];
    const vozes = desvios.map((_, i) => serra(taxa, i / 5));
    const fim = 3.2;
    let batida = 0, proxima = 0;
    const seco = mono(taxa, fim + 1.4, (t) => {
      const r = sorteio();
      if (t >= fim) {
        const d = t - fim;
        return saturar(sub(34 + 110 * Math.exp(-d * 10)) * Math.exp(-d * 2.2) * 1.5 + r * Math.exp(-d * 9), 2.5);
      }
      const x = t / fim;
      if (t >= proxima) { batida = t; proxima = t + 0.21 - 0.17 * x; }
      let soma = 0;
      desvios.forEach((d, i) => (soma += vozes[i](110 * d * 2 ** (3 * x * x))));
      const vento = passa(r, 300 + 9000 * x * x).faixa * 0.7;
      const rufo = caixa(r, 1800).faixa * Math.exp(-(t - batida) * 35) * 1.3;
      return saturar((soma * 0.2 + vento + rufo) * (0.2 + 0.8 * x), 2);
    });
    return finalizar(taxa, seco, { cauda: 1.2, sala: 0.3 });
  },
  /** Apito de samba, com a bolinha tremendo e o sopro. */
  Apito(taxa: number) {
    const a = seno(taxa), b = seno(taxa), sopro = ruido(13), banda = filtro(taxa, 5);
    const toques = [[0, 0.13], [0.18, 0.13], [0.36, 0.07], [0.47, 0.07], [0.58, 0.65]];
    const seco = mono(taxa, 1.3, (t) => {
      const bolinha = Math.sin(TAU * 38 * t);
      const hz = 2300 + 220 * bolinha;
      const som = a(hz) * 0.7 + b(hz * 1.34) * 0.35 + banda(sopro(), hz).faixa * 0.5;
      return saturar(som * (0.75 + 0.25 * bolinha), 2) * toques.reduce((s, [ini, dura]) => s + porta(t, ini, dura, 0.008, 0.02), 0);
    });
    return finalizar(taxa, seco, { cauda: 0.9, sala: 0.3 });
  },
  /** Plateia: muitas palmas, o coro gritando e assobios. */
  Aplausos(taxa: number) {
    const duracao = 3.6;
    const palmas = new Float32Array(Math.round(taxa * duracao));
    const sorteio = ruido(5);
    const entre = () => (sorteio() + 1) / 2;
    const tamanho = Math.round(taxa * 0.035);
    for (let n = 0; n < 1600; n++) {
      const ini = Math.floor(entre() * (palmas.length - tamanho));
      const forca = 0.06 + 0.16 * entre(), mao = filtro(taxa, 1.6), tom = 900 + 2200 * entre();
      for (let i = 0; i < tamanho; i++) palmas[ini + i] += mao(sorteio(), tom).faixa * forca * Math.exp((-i / taxa) * 170);
    }
    const vozes = [filtro(taxa, 3), filtro(taxa, 3)], assobio = seno(taxa);
    const seco = mono(taxa, duracao, (t) => {
      const r = sorteio();
      const coro = (vozes[0](r, 700 + 90 * Math.sin(TAU * 0.9 * t)).faixa + vozes[1](r, 1250 + 160 * Math.sin(TAU * 1.3 * t)).faixa) * 0.16;
      const fiu = assobio(1900 + 900 * Math.sin(Math.PI * Math.min(1, Math.max(0, t - 0.7) / 0.5)))
        * (porta(t, 0.7, 0.5, 0.05, 0.1) + porta(t, 2, 0.35, 0.05, 0.1)) * 0.18;
      return (palmas[Math.floor(t * taxa)] + coro + fiu) * Math.min(1, t / 0.25, (duracao - t) / 1.1);
    });
    return finalizar(taxa, seco, { cauda: 0.9, sala: 0.35 });
  },
} satisfies Record<string, (taxa: number) => Som>;

export type Efeito = keyof typeof EFEITOS;
