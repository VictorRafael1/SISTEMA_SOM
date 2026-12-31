type Filho = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> & Record<string, unknown> = {}, ...filhos: Filho[]
): HTMLElementTagNameMap[K] {
  const no = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.includes('-')) no.setAttribute(k, String(v));
    else (no as unknown as Record<string, unknown>)[k] = v;
  }
  no.append(...filhos.filter((f): f is Node | string => !!f));
  return no;
}

export const botao = (texto: string, acao: () => unknown, classe = '') =>
  el('button', { type: 'button', textContent: texto, className: classe, onclick: () => void acao() });

export const cartao = (titulo: string, ...filhos: Filho[]) => el('section', { className: 'cartao' }, el('h2', {}, titulo), ...filhos);
export const linha = (...filhos: Filho[]) => el('div', { className: 'linha' }, ...filhos);

let temporizador = 0;
export function avisar(texto: string) {
  const a = document.getElementById('aviso')!;
  a.textContent = texto;
  a.classList.add('visivel');
  clearTimeout(temporizador);
  temporizador = window.setTimeout(() => a.classList.remove('visivel'), 4000);
}

interface Pasta { values(): AsyncIterable<Pasta | { kind: 'file'; name: string; getFile(): Promise<File> }>; kind: 'directory'; name: string }
type ComSeletor = { showDirectoryPicker?: () => Promise<Pasta> };

/** Nem todo navegador de celular deixa escolher uma pasta. */
export const podeEscolherPasta = () => 'showDirectoryPicker' in window || 'webkitdirectory' in document.createElement('input');

const emOrdem = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });

async function lerPasta(pasta: Pasta, caminho: string, achados: [string, File][]) {
  for await (const item of pasta.values()) {
    if (item.kind === 'directory') await lerPasta(item, caminho + item.name + '/', achados);
    else achados.push([caminho + item.name, await item.getFile()]);
  }
}

/**
 * Lê as músicas de uma pasta direto do aparelho. O seletor de pasta do sistema não fala em "upload";
 * onde ele não existe, sobra o campo de arquivo do navegador.
 */
export async function escolherPasta(aceita: string): Promise<File[]> {
  const janela = window as unknown as ComSeletor;
  if (!janela.showDirectoryPicker) return escolherArquivo(aceita, true, true);
  try {
    const achados: [string, File][] = [];
    await lerPasta(await janela.showDirectoryPicker(), '', achados);
    return achados.sort(([a], [b]) => emOrdem(a, b)).map(([, f]) => f);
  } catch (e) {
    if ((e as Error).name !== 'AbortError') avisar('Não consegui abrir a pasta. Use "Abrir músicas" e marque todas.');
    return [];
  }
}

export function escolherArquivo(aceita: string, varios = false, pasta = false): Promise<File[]> {
  return new Promise((ok) => {
    const i = el('input', { type: 'file', accept: aceita, multiple: varios, webkitdirectory: pasta });
    i.onchange = () => ok([...(i.files ?? [])].sort((a, b) => emOrdem(a.webkitRelativePath || a.name, b.webkitRelativePath || b.name)));
    i.click();
  });
}
