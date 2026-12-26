import { PRESETS, copiar, normalizar, type AjusteEq } from '../audio/presets';

export interface Visual {
  cor: string;
  fundo: string; // cor de fundo
  escurecer: number; // 0..0.95 sobre a imagem
  nome: string;
  leds: boolean;
  estiloLed: 'vu' | 'arcoiris' | 'pulso';
  strobo: boolean;
  corMesa: 'branca' | 'preta';
  luzMesa: 'roxo' | 'tema' | 'arcoiris' | 'apagada';
}
export interface LinkSalvo { url: string; titulo: string; lista: string; }

export const TEMAS: Record<string, { cor: string; fundo: string }> = {
  Neon: { cor: '#00e5a0', fundo: '#0b0d12' },
  Fogo: { cor: '#ff5a1f', fundo: '#140a08' },
  Azul: { cor: '#2ea8ff', fundo: '#07101f' },
  Roxo: { cor: '#c35cff', fundo: '#100a18' },
  Ouro: { cor: '#ffc400', fundo: '#100e07' },
};

export const visualPadrao: Visual = { ...TEMAS.Neon, escurecer: 0.6, nome: 'MEU PAREDÃO', leds: true, estiloLed: 'vu', strobo: false, corMesa: 'branca', luzMesa: 'roxo' };

interface Dados {
  eq: AjusteEq;
  presets: Record<string, AjusteEq>;
  visual: Visual;
  links: LinkSalvo[];
}

const CHAVE = 'mesa-paredao';

function ler(texto: string | null): Dados {
  let d: Partial<Dados> = {};
  try { d = JSON.parse(texto ?? '{}') ?? {}; } catch { /* dados corrompidos: usa o padrão */ }
  return {
    eq: d.eq ? normalizar(d.eq) : copiar(PRESETS['Plano']),
    presets: Object.fromEntries(Object.entries(d.presets ?? {}).map(([n, a]) => [n, normalizar(a)])),
    visual: { ...visualPadrao, ...d.visual },
    links: Array.isArray(d.links) ? d.links.filter((l) => typeof l?.url === 'string').map((l) => ({ url: l.url, titulo: String(l.titulo ?? l.url), lista: String(l.lista ?? 'Geral') })) : [],
  };
}

export const dados: Dados = ler(localStorage.getItem(CHAVE));
export const salvar = () => localStorage.setItem(CHAVE, JSON.stringify(dados));
export const exportar = () => JSON.stringify(dados, null, 2);

export function importar(texto: string) {
  const bruto = JSON.parse(texto);
  if (!bruto || typeof bruto !== 'object' || !bruto.eq) throw new Error('arquivo não é um backup da mesa');
  Object.assign(dados, ler(texto));
  salvar();
}

// A chave do YouTube fica separada e nunca vai para o backup.
export const chaveYoutube = {
  ler: () => localStorage.getItem('mesa-yt') ?? '',
  gravar: (v: string) => localStorage.setItem('mesa-yt', v.trim()),
};
