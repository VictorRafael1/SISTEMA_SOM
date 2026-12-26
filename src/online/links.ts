export interface Player { plataforma: string; embed: string; url: string; altura: number; }

const ID_YT = /^[\w-]{11}$/;

/** Reconhece o link colado e devolve o player oficial da plataforma. */
export function reconhecer(texto: string): Player | null {
  let t = texto.trim();
  const uri = t.match(/^spotify:(track|album|playlist|artist|episode|show):(\w+)$/);
  if (uri) t = `https://open.spotify.com/${uri[1]}/${uri[2]}`;
  if (!/^https?:\/\//i.test(t)) t = 'https://' + t;
  let u: URL;
  try { u = new URL(t); } catch { return null; }
  const host = u.hostname.replace(/^(www\.|m\.)/, '');
  const partes = u.pathname.split('/').filter(Boolean);

  if (['youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) {
    const plataforma = host === 'music.youtube.com' ? 'YouTube Music' : 'YouTube';
    let video = host === 'youtu.be' ? partes[0] : u.searchParams.get('v');
    if (!video && ['shorts', 'embed', 'live'].includes(partes[0])) video = partes[1];
    const lista = u.searchParams.get('list');
    const listaOk = lista && /^[\w-]+$/.test(lista) ? lista : null;
    const base = 'https://www.youtube-nocookie.com/embed/';
    if (video && ID_YT.test(video)) return { plataforma, url: t, altura: 220, embed: `${base}${video}?playsinline=1${listaOk ? '&list=' + listaOk : ''}` };
    if (listaOk) return { plataforma, url: t, altura: 220, embed: `${base}videoseries?playsinline=1&list=${listaOk}` };
    return null;
  }

  if (host === 'open.spotify.com') {
    const p = partes[0]?.startsWith('intl-') ? partes.slice(1) : partes;
    if (!['track', 'album', 'playlist', 'artist', 'episode', 'show'].includes(p[0]) || !/^\w+$/.test(p[1] ?? '')) return null;
    return { plataforma: 'Spotify', url: t, altura: 352, embed: `https://open.spotify.com/embed/${p[0]}/${p[1]}` };
  }

  if (host === 'deezer.com') {
    const p = /^[a-z]{2}$/.test(partes[0] ?? '') ? partes.slice(1) : partes;
    if (!['track', 'album', 'playlist'].includes(p[0]) || !/^\d+$/.test(p[1] ?? '')) return null;
    return { plataforma: 'Deezer', url: t, altura: 300, embed: `https://widget.deezer.com/widget/dark/${p[0]}/${p[1]}` };
  }

  if (host === 'soundcloud.com' && partes.length) {
    return { plataforma: 'SoundCloud', url: t, altura: partes.includes('sets') ? 350 : 166, embed: 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(`https://soundcloud.com${u.pathname}`) };
  }
  return null;
}

export const BUSCAS: Record<string, (q: string) => string> = {
  'YouTube': (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q),
  'YT Music': (q) => 'https://music.youtube.com/search?q=' + encodeURIComponent(q),
  'Spotify': (q) => 'https://open.spotify.com/search/' + encodeURIComponent(q),
  'Deezer': (q) => 'https://www.deezer.com/search/' + encodeURIComponent(q),
  'SoundCloud': (q) => 'https://soundcloud.com/search?q=' + encodeURIComponent(q),
};
