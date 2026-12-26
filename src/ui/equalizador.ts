import { motor } from '../audio/engine';
import { desenharBandas, niveisPorBanda } from '../audio/analyzer';
import { BANDAS, PRESETS, copiar, type AjusteEq } from '../audio/presets';
import { dados, salvar } from '../storage/settings';
import { avisar, botao, cartao, el, linha } from './dom';
import { fader } from './fader';

const hz = (f: number) => (f >= 1000 ? f / 1000 + 'k' : String(f));
type Numerico = Exclude<keyof AjusteEq, 'bandas' | 'modoDividido'>;

export function telaEqualizador() {
  const atualizadores: (() => void)[] = [];
  const mudou = () => { motor.aplicarEq(dados.eq); salvar(); };

  const bandas = BANDAS.map((f, i) => {
    const c = fader({ rotulo: hz(f), min: -12, max: 12, passo: 0.5, valor: dados.eq.bandas[i], neutro: 0, aoMudar: (v) => { dados.eq.bandas[i] = v; mudou(); } });
    atualizadores.push(() => c.definir(dados.eq.bandas[i]));
    return c.raiz;
  });

  const controle = (rotulo: string, chave: Numerico, min: number, max: number, passo: number, unidade: string) => {
    const c = fader({ rotulo, min, max, passo, valor: dados.eq[chave], neutro: PRESETS.Plano[chave], horizontal: true,
      formato: (v) => `${v} ${unidade}`, aoMudar: (v) => { dados.eq[chave] = v; mudou(); } });
    atualizadores.push(() => c.definir(dados.eq[chave]));
    return c.raiz;
  };

  const dividido = el('input', { type: 'checkbox', checked: dados.eq.modoDividido });
  dividido.onchange = () => { dados.eq.modoDividido = dividido.checked; mudou(); };
  atualizadores.push(() => (dividido.checked = dados.eq.modoDividido));

  const usar = (a: AjusteEq) => {
    const modo = dados.eq.modoDividido; // depende da fiação, não muda com o preset
    dados.eq = { ...copiar(a), modoDividido: modo };
    atualizadores.forEach((f) => f());
    mudou();
  };

  const lista = el('div', { className: 'linha quebra' });
  const desenharPresets = () => {
    lista.replaceChildren(
      ...Object.entries(PRESETS).map(([n, a]) => botao(n, () => { usar(a); avisar('Preset: ' + n); })),
      ...Object.entries(dados.presets).map(([n, a]) => el('span', { className: 'meu' },
        botao('★ ' + n, () => { usar(a); avisar('Preset: ' + n); }),
        botao('✕', () => { if (confirm(`Apagar o preset "${n}"?`)) { delete dados.presets[n]; salvar(); desenharPresets(); } }))),
    );
  };
  desenharPresets();
  const salvarPreset = botao('Salvar ajuste atual', () => {
    const nome = prompt('Nome do preset')?.trim();
    if (!nome) return;
    dados.presets[nome] = copiar(dados.eq);
    salvar();
    desenharPresets();
  });

  const espectro = el('canvas', { className: 'espectro' });
  const raiz = el('div', {},
    cartao('Presets', lista, salvarPreset),
    cartao('Equalizador 31 bandas', espectro,
      el('div', { className: 'bandas' }, ...bandas),
      el('p', { className: 'nota' }, 'Arraste para o lado para ver todas as bandas. Toque duas vezes para zerar.'),
      botao('Zerar bandas', () => usar({ ...dados.eq, bandas: BANDAS.map(() => 0) }))),
    cartao('Filtros', controle('Corte subsônico', 'subsonico', 20, 120, 1, 'Hz'), controle('Passa-baixa', 'passaBaixa', 3000, 20000, 100, 'Hz')),
    cartao('Vias',
      controle('Corte grave/médio', 'corte1', 60, 500, 5, 'Hz'),
      controle('Corte médio/corneta', 'corte2', 1000, 8000, 100, 'Hz'),
      controle('Nível grave', 'grave', -24, 6, 0.5, 'dB'),
      controle('Nível médio', 'medio', -24, 6, 0.5, 'dB'),
      controle('Nível corneta', 'corneta', -24, 6, 0.5, 'dB'),
      linha(el('label', {}, dividido, ' Modo dividido (L = grave, R = médio/agudo)')),
      el('p', { className: 'nota' }, 'Só use o modo dividido se cada lado do cabo for para um amplificador diferente.')),
    cartao('Limitador', controle('Teto', 'teto', -18, 0, 0.5, 'dB')));

  motor.aplicarEq(dados.eq);
  atualizadores.push(() => motor.aplicarEq(dados.eq));
  setInterval(() => {
    if (motor.analisador && espectro.clientWidth) desenharBandas(espectro, niveisPorBanda(motor.analisador));
  }, 80);
  return { raiz, atualizar: () => { atualizadores.forEach((f) => f()); desenharPresets(); } };
}
