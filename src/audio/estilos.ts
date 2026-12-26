/**
 * Ritmos próprios do app. Cada compasso tem 16 passos.
 * Percussão: 'x' toca, 'X' toca forte, 'o' solto/aberto, '.' silêncio.
 * Baixo: grau do acorde ('1', '3', '5', '8') ou '.'.
 * Acorde: 'x' curto, 'X' longo, '.' silêncio.
 */
export type Peca =
  | 'bumbo' | 'caixa' | 'aro' | 'chimbal' | 'palma' | 'zabumba' | 'bacalhau'
  | 'triangulo' | 'surdo' | 'timbal' | 'tamborim' | 'pandeiro' | 'agogo' | 'prato';

export type Timbre = 'sanfona' | 'teclado' | 'violao' | 'cavaco';
export type Padrao = Partial<Record<Peca, string>> & { baixo: string; acorde: string };
export interface Estilo { bpm: number; timbre: Timbre; A: Padrao; B: Padrao; }

export const ESTILOS: Record<string, Estilo> = {
  'Forró': {
    bpm: 128, timbre: 'sanfona',
    A: { zabumba: 'X..o....X..o....', bacalhau: '......x.......x.', triangulo: 'x.ox..oxx.ox..ox',
      baixo: '1..1..5.1..1..5.', acorde: '..x...x...x...x.' },
    B: { zabumba: 'X..o..x.X..o..x.', bacalhau: '..x...x...x...xx', triangulo: 'xxoxxxoxxxoxxxox', chimbal: '..x...x...x...x.',
      baixo: '1..5..8.1..5..3.', acorde: 'x.xx..x.x.xx..x.' },
  },
  'Piseiro': {
    bpm: 150, timbre: 'teclado',
    A: { bumbo: 'X...X...X...X...', caixa: '......x.......x.', chimbal: '..x...x...x...x.',
      baixo: '1..1..1.5..5..8.', acorde: '..x...x...x...x.' },
    B: { bumbo: 'X..xX...X..xX.x.', caixa: '....x.x.....x.x.', chimbal: 'x.xxx.xxx.xxx.xx', palma: '....x.......x...',
      baixo: '1.11..5.1.11..8.', acorde: '..xx..x...xx..x.' },
  },
  'Arrocha': {
    bpm: 72, timbre: 'teclado',
    A: { bumbo: 'X.....x.X.......', aro: '....x.......x...', chimbal: 'x.x.x.x.x.x.x.x.', timbal: '...........x..xx',
      baixo: '1.....1.5.....5.', acorde: 'X.......X.......' },
    B: { bumbo: 'X..x..x.X..x....', caixa: '....x.......x...', chimbal: 'x.xxx.xxx.xxx.xx', timbal: '..x....x..x..xxx',
      baixo: '1..1..3.5..5..8.', acorde: 'X...x.x.X...x.x.' },
  },
  'Sertanejo': {
    bpm: 112, timbre: 'violao',
    A: { bumbo: 'X.......X.x.....', caixa: '....x.......x...', chimbal: 'x.x.x.x.x.x.x.x.',
      baixo: '1.......5.......', acorde: 'x...x.x...x.x.x.' },
    B: { bumbo: 'X.....x.X.x...x.', caixa: '....X.......X..x', chimbal: 'x.xxx.xxx.xxx.xx', pandeiro: 'x..x..x.x..x..x.',
      baixo: '1.....3.5.....5.', acorde: 'x.xx.xx.x.xx.xx.' },
  },
  'Swingueira': {
    bpm: 104, timbre: 'cavaco',
    A: { surdo: '....X.......X...', bumbo: 'x.......x.......', timbal: 'x..x..x...x.x...', caixa: '..xx..x...xx..x.', agogo: 'o.x...o...x.o...',
      baixo: '1..1...15..5...5', acorde: '..x..x....x..x..' },
    B: { surdo: '...xX......xX.x.', bumbo: 'x...x...x...x...', timbal: 'x.xx.xx.x.xx.xxx', caixa: 'x.xxx.xxx.xxx.xx', agogo: 'o.x.o..xo.x.o.x.',
      baixo: '1..1..1.5..58.5.', acorde: '.xx..x.x.xx..x.x' },
  },
  'Pagode': {
    bpm: 92, timbre: 'cavaco',
    A: { surdo: 'x...X...x...X...', pandeiro: 'xxoxxxoxxxoxxxox', tamborim: 'x..x..x...x..x..',
      baixo: '1...5..51...5..5', acorde: 'x.xx.x.xx.xx.x.x' },
    B: { surdo: 'x..xX..xx..xX.xx', pandeiro: 'XxoxXxoxXxoxXxox', tamborim: 'x.xx.x.x.xx.x.x.', agogo: 'o..x..o...x.o...', palma: '....x.......x...',
      baixo: '1..15.581..15.53', acorde: 'xx.xx.x.xx.x.xx.' },
  },
};

/** Virada de um compasso, comum a todos os estilos. */
export const VIRADA: Padrao = {
  bumbo: 'X.......X.x.x.x.', caixa: '..x.x.xx....XXXX', timbal: '.x.x.x..xxxx....', prato: '................',
  baixo: '1.......5.5.5.5.', acorde: 'X...............',
};

export const TONS = ['Dó', 'Dó#', 'Ré', 'Mib', 'Mi', 'Fá', 'Fá#', 'Sol', 'Láb', 'Lá', 'Sib', 'Si'];

const freq = (semitonsDeDo4: number) => 261.6256 * 2 ** (semitonsDeDo4 / 12);

/** Nota do baixo, duas oitavas abaixo, para o grau do acorde. */
export function notaBaixo(tom: number, menor: boolean, grau: string): number {
  const intervalo: Record<string, number> = { '1': 0, '3': menor ? 3 : 4, '5': 7, '8': 12 };
  // tons acima de Fá descem uma oitava para o grave não subir demais
  return freq((tom > 5 ? tom - 12 : tom) - 24 + (intervalo[grau] ?? 0));
}

export function notasAcorde(tom: number, menor: boolean): number[] {
  const raiz = tom > 5 ? tom - 12 : tom;
  return [0, menor ? 3 : 4, 7, 12].map((i) => freq(raiz + i));
}
