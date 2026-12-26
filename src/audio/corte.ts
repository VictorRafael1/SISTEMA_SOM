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
 * Virada montada com golpes do próprio loop, sempre nas 16 subdivisões do compasso de duração `c`.
 * A base continua tocando por baixo, para o ritmo não se perder. O bumbo é tirado do 3º tempo
 * e a caixa, do 2º tempo do 1º compasso do loop.
 * `em` é quando tocar dentro do compasso (`c` = 1º tempo do compasso seguinte); `de`, de onde tirar.
 */
export function planoVirada(c: number, tipo = 1): Pedaco[] {
  const p = c / 16;
  const golpe = (passo: number, de: number, volume: number, passos = 1): Pedaco => ({ em: passo * p, de: de * p, dura: passos * p, volume });
  const bumbo = (passo: number, passos = 1) => golpe(passo, 8, 1, passos);
  const caixa = (passo: number, volume: number, passos = 1) => golpe(passo, 4, volume, passos);
  const rufo = [caixa(12, 0.7), caixa(13, 0.8), caixa(14, 0.9), caixa(15, 1)];
  if (tipo === 2) return rufo; // curta: só o último tempo
  if (tipo === 3) return [ // cheia: o compasso todo e acento na volta
    bumbo(0, 2), caixa(2, 0.7, 2), caixa(4, 0.8, 2), caixa(6, 0.8, 2),
    bumbo(8), caixa(9, 0.6), caixa(10, 0.7), caixa(11, 0.8),
    bumbo(12), caixa(13, 0.8), caixa(14, 0.9), caixa(15, 1),
    golpe(16, 12, 1, 2),
  ];
  return [bumbo(8, 2), caixa(10, 0.8, 2), ...rufo]; // meio compasso
}

/**
 * Cada virada tem o seu ponto de entrada no compasso (`comeco`) e toca inteira.
 * Se esse ponto já passou, fica para o compasso seguinte.
 */
export function compassoDaVirada(posicao: number, compasso: number, comeco: number, folga = 0.06): number {
  const inicio = Math.floor(posicao / compasso) * compasso;
  return posicao + folga <= inicio + comeco ? inicio : inicio + compasso;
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

/** Grava um trecho em WAV de 16 bits, para guardar só a parte usada de um arquivo longo. */
export function paraWav(canais: Float32Array[], taxa: number): ArrayBuffer {
  const n = canais[0].length;
  const c = canais.length;
  const v = new DataView(new ArrayBuffer(44 + n * c * 2));
  const texto = (em: number, t: string) => [...t].forEach((x, i) => v.setUint8(em + i, x.charCodeAt(0)));
  texto(0, 'RIFF'); v.setUint32(4, 36 + n * c * 2, true); texto(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true); v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * c * 2, true); v.setUint16(32, c * 2, true); v.setUint16(34, 16, true);
  texto(36, 'data'); v.setUint32(40, n * c * 2, true);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) v.setInt16(44 + (i * c + k) * 2, Math.round(Math.max(-1, Math.min(1, canais[k][i])) * 32767), true);
  return v.buffer;
}
