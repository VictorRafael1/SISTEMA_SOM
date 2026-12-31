import { acharMicrofonia } from '../src/audio/antimicrofonia';
import { describe, expect, it } from 'vitest';
import { EFEITOS } from '../src/audio/efeitos';
import { ehMusica } from '../src/ui/musica-valida';
import { Limitador } from '../src/audio/limiter-core';
import { BANDAS, PRESETS, curva, normalizar } from '../src/audio/presets';
import { criarPulso } from '../src/ui/pulso';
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

describe('efeitos de DJ', () => {
  it.each(Object.entries(EFEITOS))('%s soa, não estoura e não estala nas pontas', (_nome, fazer) => {
    for (const d of fazer(22050)) {
      let pico = 0;
      for (const v of d) pico = Math.max(pico, Math.abs(v));
      expect(pico).toBeGreaterThan(0.5);
      expect(pico).toBeLessThanOrEqual(1);
      expect([d[0], d[d.length - 1]].map(Math.abs)).toEqual([0, 0]);
    }
  });
});

describe('arquivos da pasta', () => {
  const toca = (tipo: string) => tipo !== 'audio/x-ms-wma';
  it('fica só com o que dá para tocar', () => {
    expect(ehMusica('forró.MP3', '', toca)).toBe(true);
    expect(ehMusica('faixa.weba', 'audio/webm', toca)).toBe(true);
    for (const [nome, tipo] of [['._forró.mp3', 'audio/mpeg'], ['antiga.wma', 'audio/x-ms-wma'], ['capa.jpg', 'image/jpeg']]) expect(ehMusica(nome, tipo, toca)).toBe(false);
  });
});
