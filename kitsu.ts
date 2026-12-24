export type Anime = {
  id: string; title: string; poster: string | null; cover: string | null;
  rating: number | null; year: number | null; episodes: number | null;
  status: string; synopsis: string; nextRelease: string | null; subtype: string;
};
export type Episode = { number: number; title: string; airdate: string | null };

const API = 'https://kitsu.io/api/edge';

function mapAnime(d: any): Anime {
  const a = d.attributes ?? {};
  return {
    id: d.id,
    title: a.titles?.en || a.titles?.en_jp || a.canonicalTitle || 'Fără titlu',
    poster: a.posterImage?.medium || a.posterImage?.small || a.posterImage?.original || null,
    cover: a.coverImage?.large || a.coverImage?.original || a.posterImage?.original || null,
    rating: a.averageRating ? Number(a.averageRating) / 10 : null,
    year: a.startDate ? Number(a.startDate.slice(0, 4)) : null,
    episodes: a.episodeCount ?? null,
    status: a.status ?? '',
    synopsis: a.synopsis ?? '',
    nextRelease: a.nextRelease ?? null,
    subtype: a.subtype ?? 'TV',
  };
}

async function get(path: string) {
  const r = await fetch(`${API}${path}`, { headers: { Accept: 'application/vnd.api+json' } });
  if (!r.ok) throw new Error(`Kitsu ${r.status}`);
  return r.json();
}

export async function trending(): Promise<Anime[]> {
  return (await get('/trending/anime?limit=20')).data.map(mapAnime);
}
export async function rail(sort: string, extra = ''): Promise<Anime[]> {
  return (await get(`/anime?sort=${sort}&page[limit]=20${extra}`)).data.map(mapAnime);
}
export async function searchAnime(q: string): Promise<Anime[]> {
  return (await get(`/anime?filter[text]=${encodeURIComponent(q)}&page[limit]=24&sort=-userCount`)).data.map(mapAnime);
}
export async function browse(offset: number): Promise<Anime[]> {
  return (await get(`/anime?sort=-userCount&page[limit]=48&page[offset]=${offset}`)).data.map(mapAnime);
}
export async function episodes(animeId: string): Promise<Episode[]> {
  const j = await get(`/anime/${animeId}/episodes?page[limit]=20&sort=-number`);
  return j.data.map((d: any) => ({
    number: d.attributes.number,
    title: d.attributes.titles?.en_us || d.attributes.titles?.en_jp || d.attributes.canonicalTitle || `Episodul ${d.attributes.number}`,
    airdate: d.attributes.airdate ?? null,
  })).sort((x: Episode, y: Episode) => x.number - y.number);
}
/** Episodes already aired (for progress cap). Falls back to total when finished. */
export function airedCount(a: Anime, eps: Episode[]): number | null {
  if (a.status === 'finished') return a.episodes;
  const today = new Date().toISOString().slice(0, 10);
  const aired = eps.filter(e => e.airdate && e.airdate <= today);
  return aired.length ? Math.max(...aired.map(e => e.number)) : null;
}
