/** BPM escrito no nome do arquivo, como "LOOP PISADINHA 82 BPM". */
export function bpmDoNome(nome: string): number | undefined {
  const m = nome.match(/(\d{2,3})\s*[-_ ]?bpm/i) ?? nome.match(/bpm\s*[-_ ]?(\d{2,3})/i);
  const v = m ? Number(m[1]) : NaN;
  return v >= 40 && v <= 220 ? v : undefined;
}

/**
 * Descobre o BPM pelo intervalo entre as batidas (autocorrelação dos ataques).
 * Pode errar pela metade ou pelo dobro; por isso o usuário pode corrigir.
 */
export function detectarBpm(dados: Float32Array, taxa: number): number | undefined {
  const salto = Math.round(taxa / 200); // quadros de 5 ms
  const quadros = Math.min(Math.floor(dados.length / salto), 200 * 60);
  const ataques = new Float32Array(quadros);
  let antes = 0;
  for (let i = 0; i < quadros; i++) {
    let e = 0;
    for (let j = i * salto; j < (i + 1) * salto; j++) e += dados[j] * dados[j];
    const nivel = Math.log(1 + 100 * Math.sqrt(e / salto));
    ataques[i] = Math.max(0, nivel - antes);
    antes = nivel;
  }
  const media = ataques.reduce((s, v) => s + v, 0) / (quadros || 1);
  if (!(media > 1e-4)) return;
  for (let i = 0; i < quadros; i++) ataques[i] -= media;
  const r = (lag: number) => {
    let s = 0;
    for (let i = 0; i + lag < quadros; i++) s += ataques[i] * ataques[i + lag];
    return s / Math.max(1, quadros - lag);
  };
  if (quadros < 200 * 4) return;
  // 1) a menor batida que se repete com força (colcheia, semicolcheia ou o próprio tempo)
  const limite = Math.min(1300, Math.floor(quadros / 2));
  const forca: number[] = [];
  for (let lag = 29; lag <= limite; lag++) forca[lag] = r(lag);
  const picos: number[] = [];
  for (let lag = 30; lag < limite; lag++) if (forca[lag] > forca[lag - 1] && forca[lag] >= forca[lag + 1]) picos.push(lag);
  const maxima = Math.max(0, ...picos.map((l) => forca[l]));
  const menorBatida = picos.find((l) => forca[l] >= maxima * 0.6);
  if (!menorBatida) return;
  // em batida muito repetida o primeiro pico forte pode ser o compasso inteiro: divide até virar um tempo
  let unidade = menorBatida;
  while ((60 * 200) / unidade < 60) unidade /= 2;
  // 2) o tempo é essa batida vezes 1, 2, 4 ou 8 (nunca 3, que é só a síncope)
  let melhor = 0;
  let nota = -Infinity;
  for (const vezes of [1, 2, 4, 8]) {
    const bpm = (60 * 200) / (unidade * vezes);
    if (bpm < 60 || bpm > 190) continue;
    const preferencia = -Math.abs(Math.log2(bpm / 105));
    if (preferencia > nota) { nota = preferencia; melhor = unidade * vezes; }
  }
  if (!melhor) return;
  // 3) afina medindo um intervalo longo, que tem mais precisão
  let vezes = 8;
  while (vezes > 1 && melhor * vezes + 6 >= quadros / 2) vezes /= 2;
  const alvo = Math.round(melhor * vezes);
  let longo = alvo;
  for (let l = alvo - 5; l <= alvo + 5; l++) if (r(l) > r(longo)) longo = l;
  const bpm = (60 * 200 * vezes) / longo;
  // loops costumam ter BPM inteiro
  return Math.abs(bpm - Math.round(bpm)) < 0.7 ? Math.round(bpm) : Math.round(bpm * 10) / 10;
}
