import { motor, type Lado } from '../audio/engine';
import * as bib from '../storage/library';
import { avisar, botao, cartao, el, escolherArquivo, linha } from './dom';

export function telaMusicas() {
  let todas: bib.Musica[] = [];
  let listas: bib.Playlist[] = [];
  let filtro = 'tudo'; // 'tudo' | 'fav' | 'p:<pasta>' | 'l:<id da playlist>'

  const busca = el('input', { type: 'search', placeholder: 'Buscar música ou pasta' });
  const seletor = el('select', { ariaLabel: 'Mostrar' });
  const itens = el('ul', { className: 'musicas' });
  const resumo = el('small');
  const extras = el('div', { className: 'linha quebra' });

  const visiveis = () => {
    const q = busca.value.trim().toLowerCase();
    let base = todas;
    if (filtro === 'fav') base = todas.filter((m) => m.favorita);
    else if (filtro.startsWith('p:')) base = todas.filter((m) => m.pasta === filtro.slice(2));
    else if (filtro.startsWith('l:')) {
      const l = listas.find((l) => l.id === filtro.slice(2));
      base = (l?.musicas ?? []).map((id) => todas.find((m) => m.id === id)).filter((m): m is bib.Musica => !!m);
    }
    return q ? base.filter((m) => (m.nome + ' ' + m.pasta).toLowerCase().includes(q)) : base;
  };

  async function enviar(lado: Lado, id: string) {
    const fila = visiveis();
    const deck = motor.decks[lado];
    void motor.iniciar();
    deck.carregar(fila, fila.findIndex((m) => m.id === id));
    await deck.audio.play().then(
      () => avisar(`Tocando no deck ${lado}`),
      () => avisar(`Carregada no deck ${lado}: toque em ▶ na Mesa`));
  }

  async function adicionarNaPlaylist(id: string) {
    const nomes = listas.map((l) => l.nome).join(', ');
    const nome = prompt(`Adicionar a qual playlist?${nomes ? ' (' + nomes + ')' : ''}`)?.trim();
    if (!nome) return;
    const l = listas.find((l) => l.nome.toLowerCase() === nome.toLowerCase()) ?? { id: bib.novoId(), nome, musicas: [] };
    if (!l.musicas.includes(id)) l.musicas.push(id);
    await bib.gravarPlaylist(l);
    await atualizar();
    avisar('Adicionada em ' + l.nome);
  }

  function desenhar() {
    const lista = visiveis();
    const emPlaylist = filtro.startsWith('l:') ? listas.find((l) => l.id === filtro.slice(2)) : undefined;
    itens.replaceChildren(...lista.map((m) => el('li', {},
      el('div', {}, el('b', {}, m.nome), el('small', {}, m.pasta)),
      linha(
        botao('▶ A', () => enviar('A', m.id)),
        botao('▶ B', () => enviar('B', m.id)),
        botao(m.favorita ? '★' : '☆', async () => { m.favorita = !m.favorita; await bib.gravarMusica(m); desenhar(); }),
        botao('+ lista', () => adicionarNaPlaylist(m.id)),
        botao('📁', async () => {
          const pasta = prompt('Mover para qual pasta?', m.pasta)?.trim();
          if (pasta) { m.pasta = pasta; await bib.gravarMusica(m); await atualizar(); }
        }),
        botao('✕', async () => {
          if (emPlaylist) {
            emPlaylist.musicas = emPlaylist.musicas.filter((id) => id !== m.id);
            await bib.gravarPlaylist(emPlaylist);
          } else {
            if (!confirm(`Apagar "${m.nome}" da biblioteca?`)) return;
            await bib.apagarMusica(m.id);
          }
          await atualizar();
        })))));
    if (!lista.length) itens.append(el('li', { className: 'nota' }, todas.length ? 'Nada encontrado.' : 'Sua biblioteca está vazia. Importe músicas do celular ou pen drive.'));
    const mb = todas.reduce((s, m) => s + m.tamanho, 0) / 1e6;
    resumo.textContent = `${todas.length} música(s) · ${mb.toFixed(0)} MB neste aparelho`;
    extras.replaceChildren(...(emPlaylist ? [botao('Apagar esta playlist', async () => {
      if (!confirm(`Apagar a playlist "${emPlaylist.nome}"? As músicas continuam na biblioteca.`)) return;
      await bib.apagarPlaylist(emPlaylist.id);
      filtro = 'tudo';
      await atualizar();
    })] : []));
  }

  async function atualizar() {
    [todas, listas] = await Promise.all([bib.musicas(), bib.playlists()]);
    todas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const pastas = [...new Set(todas.map((m) => m.pasta))].sort();
    seletor.replaceChildren(
      new Option('Todas', 'tudo'), new Option('★ Favoritas', 'fav'),
      ...pastas.map((p) => new Option('📁 ' + p, 'p:' + p)),
      ...listas.map((l) => new Option('🎵 ' + l.nome, 'l:' + l.id)));
    seletor.value = filtro;
    if (seletor.value !== filtro) seletor.value = filtro = 'tudo';
    desenhar();
  }

  busca.oninput = desenhar;
  seletor.onchange = () => { filtro = seletor.value; desenhar(); };

  const importar = botao('Importar músicas', async () => {
    const arquivos = await escolherArquivo('audio/*', true);
    if (!arquivos.length) return;
    const pasta = prompt('Em qual pasta guardar?', 'Geral')?.trim() || 'Geral';
    await navigator.storage?.persist?.(); // pede para o sistema não apagar
    let ok = 0;
    for (const a of arquivos) {
      try {
        await bib.gravarMusica({ id: bib.novoId(), nome: a.name.replace(/\.[^.]+$/, ''), pasta, favorita: false, tamanho: a.size, criada: Date.now(), blob: a.slice(0, a.size, a.type) });
        ok++;
      } catch {
        avisar('Sem espaço no aparelho para guardar mais músicas');
        break;
      }
    }
    await atualizar();
    if (ok) avisar(`${ok} música(s) guardada(s)`);
  }, 'ativo');

  void atualizar().catch(() => avisar('Este navegador não permitiu abrir a biblioteca (modo anônimo?)'));
  return el('div', {}, cartao('Minhas músicas', linha(importar, resumo), busca, seletor, extras, itens));
}
