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

/** Nem todo navegador de celular deixa escolher uma pasta. */
export const podeEscolherPasta = () => 'webkitdirectory' in document.createElement('input');

export function escolherArquivo(aceita: string, varios = false, pasta = false): Promise<File[]> {
  return new Promise((ok) => {
    const i = el('input', { type: 'file', accept: aceita, multiple: varios, webkitdirectory: pasta });
    i.onchange = () => ok([...(i.files ?? [])]);
    i.click();
  });
}
