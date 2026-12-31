/** Deixa de fora capas, arquivos ocultos (como os "._" que o Mac grava no pendrive) e formatos que o aparelho não toca. */
export function ehMusica(nome: string, tipo: string, toca: (tipo: string) => boolean) {
  if (nome.startsWith('.')) return false;
  return /\.(mp3|m4a|wav|ogg|opus|flac|aac)$/i.test(nome) || (tipo.startsWith('audio/') && toca(tipo));
}
