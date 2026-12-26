/** Onde o som começa e termina (em segundos), ignorando o silêncio das pontas. */
export function semSilencio(dados: Float32Array, taxa: number, limite = 0.02): [number, number] {
  let ini = 0;
  let fim = dados.length - 1;
  while (ini < fim && Math.abs(dados[ini]) < limite) ini++;
  while (fim > ini && Math.abs(dados[fim]) < limite) fim--;
  return fim > ini ? [ini / taxa, (fim + 1) / taxa] : [0, dados.length / taxa];
}

/** Duração exata de `compassos` de 4 tempos na velocidade `bpm`. */
export const duracaoCompassos = (bpm: number, compassos: number) => (compassos * 4 * 60) / bpm;

export interface Pedaco { em: number; de: number; dura: number; volume: number; }

/**
 * Virada montada com pedaços do próprio loop, em um compasso de duração `c`:
 * dois tempos normais, um repetindo a batida do 2º tempo em colcheias e um em semicolcheias, crescendo.
 * `em` é quando tocar dentro do compasso; `de`, de onde tirar dentro do 1º compasso do loop.
 */
export function planoVirada(c: number, tipo = 1): Pedaco[] {
  const p = c / 16;
  const pedaco = (passo: number, de: number, passos: number, volume = 1): Pedaco => ({ em: passo * p, de: de * p, dura: passos * p, volume });
  // 2: curta, só o último tempo muda
  if (tipo === 2) return [pedaco(0, 0, 12), pedaco(12, 4, 1, 0.8), pedaco(13, 4, 1, 0.9), pedaco(14, 0, 1, 1), pedaco(15, 4, 1, 1.1)];
  // 3: cheia, o compasso todo picado entre a batida do 1º e a do 2º tempo
  if (tipo === 3) return [
    pedaco(0, 0, 3), pedaco(3, 0, 3), pedaco(6, 4, 2), pedaco(8, 0, 2), pedaco(10, 4, 2),
    ...[0, 1, 2, 3].map((i) => pedaco(12 + i, i < 2 ? 0 : 4, 1, 0.8 + i * 0.1)),
  ];
  return [
    pedaco(0, 0, 8),
    pedaco(8, 4, 2, 0.85), pedaco(10, 4, 2, 0.95),
    pedaco(12, 4, 1, 0.75), pedaco(13, 4, 1, 0.85), pedaco(14, 4, 1, 0.95), pedaco(15, 4, 1, 1.1),
  ];
}

/** Quanto falta (no áudio do loop) até o próximo compasso, com uma folga para agendar. */
export function ateProximoCompasso(posicao: number, compasso: number, folga = 0.06): number {
  const falta = compasso - (posicao % compasso);
  return falta < folga ? falta + compasso : falta;
}

/** Mantém o trecho dentro do arquivo e com pelo menos meio segundo. */
export function limitarTrecho(inicio: number, fim: number, duracao: number): [number, number] {
  const i = Math.max(0, Math.min(Number.isFinite(inicio) ? inicio : 0, duracao - 0.5));
  const f = Math.min(duracao, Math.max(Number.isFinite(fim) ? fim : duracao, i + 0.5));
  return [i, f];
}

/**
 * Encaixa um arquivo de virada de `len` segundos em compassos inteiros, para ela terminar junto com o compasso.
 * Virada mais curta começa num tempo mais adiante; a sobra (cauda de prato) é cortada.
 */
export function encaixarVirada(len: number, compasso: number): { atraso: number; toca: number; dura: number } {
  const dura = Math.max(1, Math.ceil(len / compasso - 0.15)) * compasso;
  const tempo = compasso / 4;
  const atraso = Math.max(0, Math.floor((dura - len) / tempo + 0.15)) * tempo;
  return { atraso, toca: Math.min(len, dura - atraso), dura };
}
