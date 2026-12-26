import { motor, podeCapturar } from '../audio/engine';
import { BUSCAS, reconhecer, type Player } from '../online/links';
import { chaveYoutube, dados, salvar } from '../storage/settings';
import { avisar, botao, cartao, el, linha } from './dom';
import { alternarOnline } from './online-mesa';

export function telaOnline() {
  const palco = el('div');
  const link = el('input', { type: 'url', placeholder: 'Cole o link da música ou playlist' });
  const salvos = el('ul', { className: 'musicas' });
  const busca = el('input', { type: 'search', placeholder: 'Nome da música ou artista' });
  const resultados = el('ul', { className: 'musicas' });
  let atual: Player | null = null;

  const pelaMesa = podeCapturar();
  const estado = el('p', { className: 'resultado' });
  const ligar = botao('', alternarOnline);
  const pintarEstado = () => {
    ligar.textContent = motor.onlineLigado ? 'Desligar da mesa' : 'Ligar na mesa';
    ligar.classList.toggle('ativo', !motor.onlineLigado);
    estado.textContent = motor.onlineLigado ? 'Passando pela mesa (canal 6).' : 'Ainda NÃO está passando pela mesa.';
  };
  motor.aoMudarOnline.push(pintarEstado);
  pintarEstado();

  function tocar(p: Player) {
    atual = p;
    if (pelaMesa) {
      // o player precisa ficar em outra aba para o som poder passar pela mesa
      const aba = window.open(p.url, 'plataforma');
      if (aba) aba.opener = null;
      palco.replaceChildren(linha(botao('Salvar link', () => guardar(p.url))));
      if (!motor.onlineLigado) avisar('Dê play na outra aba, volte aqui e clique em "Ligar na mesa".');
      return;
    }
    const quadro = el('iframe', { src: p.embed, title: 'Player ' + p.plataforma, allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', referrerPolicy: 'strict-origin-when-cross-origin' });
    quadro.style.height = p.altura + 'px';
    palco.replaceChildren(quadro, linha(
      botao('Salvar link', () => guardar(p.url)),
      el('a', { href: p.url, target: '_blank', rel: 'noopener', textContent: 'Abrir no ' + p.plataforma }),
      botao('Fechar', () => { atual = null; palco.replaceChildren(); })));
  }

  function guardar(url: string, sugestao = '') {
    const titulo = prompt('Nome para este link', sugestao)?.trim();
    if (!titulo) return;
    const lista = prompt('Em qual lista?', 'Geral')?.trim() || 'Geral';
    dados.links.push({ url, titulo, lista });
    salvar();
    desenharSalvos();
  }

  function abrirColado() {
    const p = reconhecer(link.value);
    if (!p) return avisar('Link não reconhecido. Use o link completo de YouTube, Spotify, Deezer ou SoundCloud.');
    tocar(p);
  }
  link.onkeydown = (e) => { if (e.key === 'Enter') abrirColado(); };

  function desenharSalvos() {
    const ordenados = [...dados.links].sort((a, b) => a.lista.localeCompare(b.lista) || a.titulo.localeCompare(b.titulo));
    salvos.replaceChildren(...ordenados.map((l) => el('li', {},
      el('div', {}, el('b', {}, l.titulo), el('small', {}, `${l.lista} · ${reconhecer(l.url)?.plataforma ?? 'link'}`)),
      linha(
        botao('▶', () => { const p = reconhecer(l.url); if (p) { tocar(p); palco.scrollIntoView({ behavior: 'smooth' }); } }),
        botao('✕', () => { if (confirm(`Remover "${l.titulo}"?`)) { dados.links.splice(dados.links.indexOf(l), 1); salvar(); desenharSalvos(); } })))));
    if (!ordenados.length) salvos.append(el('li', { className: 'nota' }, 'Nenhum link salvo ainda.'));
  }

  async function buscarAqui() {
    const chave = chaveYoutube.ler();
    if (!chave) return avisar('Para buscar aqui dentro, informe sua chave do YouTube abaixo. Sem ela, use os botões de busca.');
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.search = String(new URLSearchParams({ part: 'snippet', type: 'video', maxResults: '10', q: busca.value, key: chave }));
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(String(r.status));
      const json: { items: { id: { videoId: string }; snippet: { title: string; channelTitle: string } }[] } = await r.json();
      const texto = (s: string) => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent ?? s;
      resultados.replaceChildren(...json.items.map((i) => {
        const video = 'https://www.youtube.com/watch?v=' + i.id.videoId;
        const titulo = texto(i.snippet.title);
        return el('li', {},
          el('div', {}, el('b', {}, titulo), el('small', {}, texto(i.snippet.channelTitle))),
          linha(botao('▶', () => { tocar(reconhecer(video)!); palco.scrollIntoView({ behavior: 'smooth' }); }), botao('Salvar', () => guardar(video, titulo))));
      }));
    } catch {
      avisar('A busca falhou. Confira a chave e a internet.');
    }
  }

  const campoChave = el('input', { type: 'password', placeholder: 'Chave da YouTube Data API (opcional)', value: chaveYoutube.ler(), autocomplete: 'off' });
  campoChave.onchange = () => { chaveYoutube.gravar(campoChave.value); avisar('Chave guardada só neste aparelho'); };

  desenharSalvos();
  return el('div', {},
    cartao('Tocar de uma plataforma',
      el('p', { className: 'nota' }, pelaMesa
        ? '1. Abra a música (ela toca em outra aba). 2. Clique em "Ligar na mesa", escolha essa aba e deixe marcado "Compartilhar áudio da aba".'
        : 'Neste aparelho o som sai direto do player e NÃO passa pela mesa. Para passar, use o Chrome ou o Edge no computador.'),
      link, botao('Abrir', abrirColado, pelaMesa ? '' : 'ativo'), palco,
      pelaMesa ? ligar : null, pelaMesa ? estado : null),
    cartao('Procurar', busca,
      el('div', { className: 'linha quebra' }, ...Object.entries(BUSCAS).map(([nome, url]) =>
        botao(nome, () => { if (busca.value.trim()) window.open(url(busca.value), '_blank', 'noopener'); else avisar('Digite o que quer procurar'); }))),
      botao('Buscar aqui dentro (YouTube)', buscarAqui), resultados, campoChave),
    cartao('Links salvos', salvos));
}
