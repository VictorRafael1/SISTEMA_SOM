import { gravarImagem, imagem } from '../storage/library';
import { TEMAS, dados, exportar, importar, salvar, visualPadrao } from '../storage/settings';
import { avisar, botao, cartao, el, escolherArquivo, linha } from './dom';
import { fader } from './fader';

const urls: Record<string, string> = {};

async function mostrarImagem(nome: 'fundo' | 'logo') {
  const blob = await imagem(nome).catch(() => undefined);
  if (urls[nome]) URL.revokeObjectURL(urls[nome]);
  urls[nome] = blob ? URL.createObjectURL(blob) : '';
  if (nome === 'fundo') document.getElementById('fundo')!.style.backgroundImage = urls.fundo ? `url("${urls.fundo}")` : '';
  else {
    const logo = document.getElementById('logo') as HTMLImageElement;
    logo.hidden = !urls.logo;
    if (urls.logo) logo.src = urls.logo;
  }
}

export function aplicarVisual() {
  const v = dados.visual;
  const s = document.documentElement.style;
  s.setProperty('--cor', v.cor);
  s.setProperty('--fundo', v.fundo);
  s.setProperty('--escurecer', String(v.escurecer));
  document.getElementById('nome')!.textContent = v.nome;
  void mostrarImagem('fundo');
  void mostrarImagem('logo');
}

export function telaVisual(aoRestaurar: () => void) {
  const raiz = el('div');

  const mudar = () => { salvar(); aplicarVisual(); };
  const cor = (rotulo: string, chave: 'cor' | 'fundo') => {
    const i = el('input', { type: 'color', value: dados.visual[chave] });
    i.oninput = () => { dados.visual[chave] = i.value; salvar(); document.documentElement.style.setProperty('--' + chave, i.value); };
    return el('label', { className: 'campo' }, rotulo, i);
  };
  const marcar = (rotulo: string, chave: 'leds' | 'strobo') => {
    const i = el('input', { type: 'checkbox', checked: dados.visual[chave] });
    i.onchange = () => {
      if (chave === 'strobo' && i.checked && !confirm('Luz piscando pode causar mal-estar ou crise em pessoas com epilepsia fotossensível. Ligar o strobo?')) i.checked = false;
      dados.visual[chave] = i.checked;
      salvar();
    };
    return el('label', {}, i, ' ' + rotulo);
  };
  const escolher = (nome: 'fundo' | 'logo', rotulo: string) => linha(
    botao(rotulo, async () => {
      const [arquivo] = await escolherArquivo('image/*');
      if (!arquivo) return;
      try { await gravarImagem(nome, arquivo); await mostrarImagem(nome); } catch { avisar('Não consegui guardar a imagem'); }
    }),
    botao('Remover', async () => { await gravarImagem(nome, null); await mostrarImagem(nome); }));

  function desenhar() {
    const nome = el('input', { type: 'text', value: dados.visual.nome, maxLength: 30 });
    nome.oninput = () => { dados.visual.nome = nome.value; salvar(); document.getElementById('nome')!.textContent = nome.value; };
    const estilo = el('select', {},
      new Option('VU (verde, amarelo, vermelho)', 'vu'), new Option('Arco-íris', 'arcoiris'), new Option('Pulso', 'pulso'));
    estilo.value = dados.visual.estiloLed;
    estilo.onchange = () => { dados.visual.estiloLed = estilo.value as typeof dados.visual.estiloLed; salvar(); };

    const escolha = <K extends 'corMesa' | 'luzMesa'>(chave: K, opcoes: [string, string][]) => {
      const s = el('select', {}, ...opcoes.map(([v, t]) => new Option(t, v)));
      s.value = dados.visual[chave];
      s.onchange = () => { dados.visual[chave] = s.value as typeof dados.visual[K]; salvar(); };
      return s;
    };

    raiz.replaceChildren(
      cartao('Identidade', el('label', { className: 'campo' }, 'Nome do paredão', nome), escolher('logo', 'Escolher logo'), escolher('fundo', 'Escolher imagem de fundo'),
        fader({ rotulo: 'Escurecer o fundo', min: 0, max: 0.95, passo: 0.05, valor: dados.visual.escurecer, horizontal: true, formato: (v) => Math.round(v * 100) + '%',
          aoMudar: (v) => { dados.visual.escurecer = v; salvar(); document.documentElement.style.setProperty('--escurecer', String(v)); } }).raiz),
      cartao('Cores',
        el('div', { className: 'linha quebra' }, ...Object.entries(TEMAS).map(([n, t]) => botao(n, () => { Object.assign(dados.visual, t); mudar(); desenhar(); }))),
        cor('Cor de destaque', 'cor'), cor('Cor do fundo', 'fundo')),
      cartao('Mesa de som',
        el('label', { className: 'campo' }, 'Cor da mesa', escolha('corMesa', [['branca', 'Branca'], ['preta', 'Preta']])),
        el('label', { className: 'campo' }, 'Luz dos botões', escolha('luzMesa', [['roxo', 'Onda rosa, roxa e azul'], ['tema', 'Cor do tema'], ['arcoiris', 'Arco-íris em movimento'], ['apagada', 'Apagada']]))),
      cartao('Iluminação', linha(marcar('LEDs', 'leds')), el('label', { className: 'campo' }, 'Estilo dos LEDs', estilo), linha(marcar('Strobo na tela', 'strobo')),
        el('p', { className: 'nota' }, 'As luzes seguem o grave das músicas da mesa. Para acompanharem o som das plataformas, ligue a medição pelo microfone em Ferramentas.')),
      cartao('Backup',
        el('p', { className: 'nota' }, 'Guarda presets, ajustes, cores e links. Músicas e imagens não entram no arquivo.'),
        linha(
          botao('Exportar', () => {
            const url = URL.createObjectURL(new Blob([exportar()], { type: 'application/json' }));
            el('a', { href: url, download: 'mesa-paredao-backup.json' }).click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }),
          botao('Importar', async () => {
            const [arquivo] = await escolherArquivo('.json,application/json');
            if (!arquivo || !confirm('Substituir os ajustes atuais pelos do backup?')) return;
            try { importar(await arquivo.text()); aplicarVisual(); desenhar(); aoRestaurar(); avisar('Backup restaurado'); }
            catch { avisar('Este arquivo não é um backup válido'); }
          }),
          botao('Visual padrão', () => { dados.visual = { ...visualPadrao }; mudar(); desenhar(); }))));
  }
  desenhar();
  return raiz;
}
