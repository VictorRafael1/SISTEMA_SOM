export interface Musica { id: string; nome: string; pasta: string; favorita: boolean; tamanho: number; criada: number; blob: Blob; }
export interface Playlist { id: string; nome: string; musicas: string[]; }

let banco: Promise<IDBDatabase> | undefined;

function abrir(): Promise<IDBDatabase> {
  return (banco ??= new Promise((ok, erro) => {
    const r = indexedDB.open('mesa-paredao', 2);
    r.onupgradeneeded = () => {
      // cria só o que falta, para quem já tem músicas guardadas não perder nada
      const lojas = r.result.objectStoreNames;
      for (const nome of ['musicas', 'playlists', 'loops']) if (!lojas.contains(nome)) r.result.createObjectStore(nome, { keyPath: 'id' });
      if (!lojas.contains('imagens')) r.result.createObjectStore('imagens');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  }));
}

async function tx<T>(loja: string, modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const t = db.transaction(loja, modo);
    const r = fn(t.objectStore(loja));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => erro(t.error);
  });
}

export const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const musicas = () => tx<Musica[]>('musicas', 'readonly', (s) => s.getAll());
export const gravarMusica = (m: Musica) => tx('musicas', 'readwrite', (s) => s.put(m));
export const apagarMusica = (id: string) => tx('musicas', 'readwrite', (s) => s.delete(id));
export const playlists = () => tx<Playlist[]>('playlists', 'readonly', (s) => s.getAll());
export const gravarPlaylist = (p: Playlist) => tx('playlists', 'readwrite', (s) => s.put(p));
export const apagarPlaylist = (id: string) => tx('playlists', 'readwrite', (s) => s.delete(id));
export const imagem = (nome: string) => tx<Blob | undefined>('imagens', 'readonly', (s) => s.get(nome));
export const gravarImagem = (nome: string, b: Blob | null) =>
  tx<unknown>('imagens', 'readwrite', (s) => (b ? s.put(b, nome) : s.delete(nome)) as IDBRequest<unknown>);

/** Última pasta aberta, para reabrir sem procurar de novo. Fica junto das imagens, numa loja de chave e valor. */
export const ultimaPasta = <T>() => tx<T | undefined>('imagens', 'readonly', (s) => s.get('ultima-pasta'));
export const gravarUltimaPasta = (pasta: unknown) => tx('imagens', 'readwrite', (s) => s.put(pasta, 'ultima-pasta'));
