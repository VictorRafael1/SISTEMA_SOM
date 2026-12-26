import { acharMicrofonia } from '../src/audio/antimicrofonia';
/// <reference types="vite/client" />
import sons from '../src/audio/sons.json';
import { describe, expect, it } from 'vitest';
import { ateProximoCompasso, planoVirada, compassoDaVirada, encaixarVirada, paraWav, duracaoCompassos, limitarTrecho, semSilencio } from '../src/audio/corte';
import { ESTILOS, VIRADA, notaBaixo, notasAcorde } from '../src/audio/estilos';
import { Limitador } from '../src/audio/limiter-core';
import { BANDAS, PRESETS, curva, normalizar } from '../src/audio/presets';
import { criarPulso } from '../src/ui/pulso';
import { bpmDoNome, detectarBpm } from '../src/audio/tempo';
import { reconhecer } from '../src/online/links';
import { correnteBateria, impedancia, tensaoRms } from '../src/ui/calculos';

describe('links', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'YouTube', '/embed/dQw4w9WgXcQ'],
    ['youtu.be/dQw4w9WgXcQ', 'YouTube', '/embed/dQw4w9WgXcQ'],
    ['https://youtube.com/shorts/dQw4w9WgXcQ', 'YouTube', '/embed/dQw4w9WgXcQ'],
    ['https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RDAMVM', 'YouTube Music', 'list=RDAMVM'],
    ['https://www.youtube.com/playlist?list=PL123abc', 'YouTube', 'videoseries'],
    ['https://open.spotify.com/intl-pt/track/4uLU6hMCjMI75M1A2tKUQC?si=x', 'Spotify', '/embed/track/4uLU6hMCjMI75M1A2tKUQC'],
    ['spotify:playlist:37i9dQZF1DXcBWIGoYBM5M', 'Spotify', '/embed/playlist/'],
    ['https://www.deezer.com/br/track/3135556', 'Deezer', '/widget/dark/track/3135556'],
    ['https://soundcloud.com/artista/faixa', 'SoundCloud', encodeURIComponent('https://soundcloud.com/artista/faixa')],
  ])('%s', (url, plataforma, trecho) => {
    const p = reconhecer(url);
    expect(p?.plataforma).toBe(plataforma);
    expect(p?.embed).toContain(trecho);
  });
  it('recusa o que não conhece', () => {
    for (const t of ['', 'abc', 'https://evil.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'https://youtube.com.evil.com/x']) expect(reconhecer(t)).toBeNull();
  });
});

describe('presets', () => {
  it('tem 31 bandas dentro da faixa', () => {
    expect(BANDAS).toHaveLength(31);
    for (const p of Object.values(PRESETS)) {
      expect(p.bandas).toHaveLength(31);
      expect(normalizar(p)).toEqual(p);
    }
  });
  it('interpola a curva', () => {
    const c = curva([[20, 0], [20000, 6]]);
    expect([c[0], c[30]]).toEqual([0, 6]);
  });
  it('corrige dados inválidos', () => {
    const a = normalizar({ bandas: [99, 'x'], teto: 50, subsonico: NaN });
    expect(a.bandas.slice(0, 2)).toEqual([12, 0]);
    expect(a.teto).toBe(0);
    expect(a.subsonico).toBe(30);
  });
});

describe('limitador', () => {
  const rodar = (sinal: Float32Array, teto: number) => {
    const lim = new Limitador(48000, 1);
    const saida = new Float32Array(sinal.length);
    for (let i = 0; i < sinal.length; i += 128) lim.processar([sinal.subarray(i, i + 128)], [saida.subarray(i, i + 128)], teto);
    return saida;
  };
  const onda = (amp: number) => Float32Array.from({ length: 48000 }, (_, i) => amp * Math.sin((2 * Math.PI * 60 * i) / 48000));

  it('não passa do teto', () => {
    const s = onda(3);
    s[1000] = 8;
    expect(Math.max(...rodar(s, 0.5).map(Math.abs))).toBeLessThanOrEqual(0.5);
  });
  it('não altera sinal baixo, só atrasa', () => {
    const e = onda(0.3);
    const s = rodar(e, 0.9);
    const atraso = Math.round(48000 * 0.005) - 1;
    for (let i = 1000; i < 2000; i++) expect(s[i]).toBeCloseTo(e[i - atraso], 5);
  });
  it('reduz o ganho antes do pico, sem depender do corte seco', () => {
    const e = new Float32Array(2000).fill(0.4);
    e[1000] = 4;
    const s = rodar(e, 1);
    const atraso = Math.round(48000 * 0.005) - 1;
    expect(s[1000 + atraso]).toBeCloseTo(1, 3);
    expect(s[900 + atraso]).toBeLessThan(0.4);
  });
});

describe('pulso da mesa', () => {
  it('sobe na batida e cai entre elas', () => {
    const pulso = criarPulso();
    const niveis = Array.from({ length: 180 }, (_, i) => pulso(i % 30 < 6 ? 0.9 : 0.3, 1 / 60));
    expect(niveis[150]).toBeGreaterThan(0.9);
    expect(niveis[179]).toBeLessThan(0.3);
  });
  it('fica apagado no silêncio', () => {
    expect(criarPulso()(0, 1 / 60)).toBe(0);
  });
});

describe('ritmos', () => {
  it('tem os seis estilos com compassos de 16 passos', () => {
    expect(Object.keys(ESTILOS)).toEqual(['Forró', 'Piseiro', 'Arrocha', 'Sertanejo', 'Swingueira', 'Pagode']);
    for (const p of [VIRADA, ...Object.values(ESTILOS).flatMap((e) => [e.A, e.B])]) {
      for (const linha of Object.values(p)) expect(linha).toHaveLength(16);
      expect(p.baixo).toMatch(/^[1358.]+$/);
    }
  });
  it('monta baixo e acordes no tom', () => {
    expect(notaBaixo(0, false, '1')).toBeCloseTo(65.41, 1);
    expect(notaBaixo(0, false, '8')).toBeCloseTo(130.81, 1);
    expect(notasAcorde(9, true).map(Math.round)).toEqual([220, 262, 330, 440]);
  });
});

describe('gravações', () => {
  it('todo arquivo citado existe', () => {
    const nomes = [...Object.values(sons.percussao).flatMap((p) => p.arquivos), ...Object.values(sons.notas).flatMap((n) => n.map(([nome]) => String(nome)))];
    const arquivos = Object.keys(import.meta.glob('../public/sons/*.m4a', { query: '?url' }));
    for (const n of nomes) expect(arquivos).toContain(`../public/sons/${n}.m4a`);
  });
  it('as afinações estão na faixa de cada instrumento', () => {
    const faixa = { baixo: [35, 100], violao: [75, 800], sanfona: [110, 600] };
    for (const [inst, notas] of Object.entries(sons.notas)) {
      const [min, max] = faixa[inst as keyof typeof faixa];
      for (const [, f] of notas) { expect(f).toBeGreaterThan(min); expect(f).toBeLessThan(max); }
    }
  });
});

describe('corte dos loops', () => {
  it('tira o silêncio das pontas', () => {
    const d = new Float32Array(1000);
    d.fill(0.5, 200, 700);
    expect(semSilencio(d, 100)).toEqual([2, 7]);
  });
  it('calcula o trecho pelo BPM', () => {
    expect(duracaoCompassos(82, 4)).toBeCloseTo(11.707, 3);
  });
  it('mantém o trecho dentro do arquivo', () => {
    expect(limitarTrecho(-3, 99, 10)).toEqual([0, 10]);
    expect(limitarTrecho(8, 2, 10)).toEqual([8, 8.5]);
  });
});

describe('virada do loop', () => {
  it('as três viradas caem só nas subdivisões do compasso e vão até o fim dele', () => {
    for (const tipo of [1, 2, 3]) {
      const golpes = planoVirada(2, tipo);
      for (const g of golpes) expect((g.em * 8) % 1).toBeCloseTo(0);
      expect(golpes.some((g) => g.em === 1.875)).toBe(true);
    }
  });
  it('a virada toca inteira, neste compasso ou no próximo', () => {
    expect(compassoDaVirada(0.2, 2, 1)).toBe(0); // ainda não chegou no 3º tempo
    expect(compassoDaVirada(3.2, 2, 1)).toBe(4); // já passou
    expect(compassoDaVirada(3.2, 2, 1.5)).toBe(2);
    expect(compassoDaVirada(2.5, 2, 0)).toBe(4);
  });
  it('encaixa o arquivo de virada no compasso', () => {
    expect(encaixarVirada(2, 2)).toEqual({ atraso: 0, toca: 2, dura: 2 });
    expect(encaixarVirada(1, 2)).toEqual({ atraso: 1, toca: 1, dura: 2 }); // meio compasso: entra no 3º tempo
    expect(encaixarVirada(2.2, 2)).toEqual({ atraso: 0, toca: 2, dura: 2 }); // cauda cortada
    expect(encaixarVirada(4, 2)).toEqual({ atraso: 0, toca: 4, dura: 4 });
  });
  it('entra no começo do próximo compasso', () => {
    expect(ateProximoCompasso(0.5, 2)).toBeCloseTo(1.5);
    expect(ateProximoCompasso(7.99, 2)).toBeCloseTo(2.01);
  });
});

describe('andamento', () => {
  const batidas = (bpm: number, segundos = 24) => {
    const taxa = 22050;
    return Float32Array.from({ length: taxa * segundos }, (_, i) => {
      const t = (i / taxa) % (60 / bpm);
      return Math.exp(-t * 20) * Math.sin((2 * Math.PI * 80 * i) / taxa);
    });
  };
  it.each([82, 100, 128])('descobre %i BPM', (bpm) => {
    expect(detectarBpm(batidas(bpm), 22050)).toBeCloseTo(bpm, 0);
  });
  it('não confunde a síncope 3-3-2 com o tempo', () => {
    const taxa = 22050;
    const colcheia = 60 / 82 / 2;
    const d = Float32Array.from({ length: taxa * 30 }, (_, i) => {
      const s = i / taxa;
      const passo = Math.floor(s / colcheia);
      const t = s - passo * colcheia;
      const forte = [0, 3, 6].includes(passo % 8) ? 1 : 0.25;
      return forte * Math.exp(-t * 30) * Math.sin((2 * Math.PI * 80 * i) / taxa);
    });
    expect(detectarBpm(d, taxa)).toBeCloseTo(82, 0);
  });
  it('acha o BPM quando só o compasso inteiro se repete com força', () => {
    const taxa = 22050;
    const compasso = 240 / 115;
    const batidas = [0, 0.11, 0.3, 0.52, 0.61, 0.83]; // posições irregulares dentro do compasso
    const d = Float32Array.from({ length: taxa * 40 }, (_, i) => {
      const s = (i / taxa) % compasso;
      const ultima = batidas.map((b) => s - b * compasso).filter((x) => x >= 0);
      return Math.exp(-Math.min(...ultima) * 40) * Math.sin((2 * Math.PI * 80 * i) / taxa);
    });
    expect(detectarBpm(d, taxa)).toBeCloseTo(115, 0);
  });
  it('grava o trecho em WAV', () => {
    const v = new DataView(paraWav([new Float32Array([0, 1, -1])], 8000));
    expect([v.byteLength, v.getUint32(24, true), v.getInt16(46, true)]).toEqual([50, 8000, 32767]);
  });
  it('não inventa BPM no silêncio', () => {
    expect(detectarBpm(new Float32Array(22050 * 10), 22050)).toBeUndefined();
  });
  it('lê o BPM do nome', () => {
    expect(bpmDoNome('LOOP PISADINHA 82 BPM')).toBe(82);
    expect(bpmDoNome('videoplayback (1)')).toBeUndefined();
  });
});

describe('calculadora', () => {
  it('impedância, tensão e corrente', () => {
    expect(impedancia(8, 1, 2)).toBe(4);
    expect(impedancia(4, 2, 2)).toBe(4);
    expect(tensaoRms(100, 4)).toBe(20);
    expect(correnteBateria(882)).toBeCloseTo(100, 0);
  });
});

describe('anti-microfonia', () => {
  const espectro = (picos: [number, number][]) => {
    const d = new Float32Array(2048).fill(-90);
    for (const [i, v] of picos) { d[i - 1] = v - 6; d[i] = v; d[i + 1] = v - 6; }
    return d;
  };
  it('acha um apito isolado', () => expect(acharMicrofonia(espectro([[100, -15]]), 11.72)).toBeCloseTo(1172, 0));
  it('não confunde com voz, que tem harmônicos', () => expect(acharMicrofonia(espectro([[30, -15], [60, -22], [90, -28]]), 11.72)).toBeUndefined());
  it('ignora som baixo', () => expect(acharMicrofonia(espectro([[100, -60]]), 11.72)).toBeUndefined());
});
