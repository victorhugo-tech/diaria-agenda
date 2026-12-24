/** Eventos do Google pela SerpApi. Só o coletor usa: a chave nunca vai dentro do app. */
import { br, slug, type CityEvent, type Fetcher } from './agenda.ts';
import { findVenue } from './venues.ts';

const H = 3600e3, DAY = 24 * H, EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
type Spot = [lat: number, lng: number] | null;
/** "Sat, Jan 16, 9:30 PM – 1 AM", "Jan 16, 2027, 8 – 11 PM". Sem hora, não serve. */
export function parseWhen(when: string, now: number): { start: number; end: number } | null {
  const s = when.replace(/[\u00a0\u202f\u2009]/g, ' '), d = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:,? (20\d{2}))?/i); if (!d) return null;
  const m = EN.indexOf(d[1].toLowerCase()), y = new Date(now - 3 * H).getUTCFullYear(), year = d[3] ? +d[3] : br(y, m, +d[2], 23) < now - 60 * DAY ? y + 1 : y;
  const t = [...s.slice(d.index! + d[0].length).matchAll(/(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?m?\b/gi)].filter((x) => +x[1] <= 12), last = t.map((x) => x[3]).filter(Boolean); if (!t.length || !last.length) return null;
  const at = (x: RegExpMatchArray, half: string) => (+x[1] % 12) + (half.toLowerCase() === 'p' ? 12 : 0) + +(x[2] ?? 0) / 60, base = br(year, m, +d[2], 0), a = at(t[0], t[0][3] ?? last[0]!), start = base + a * H;
  let end = start + (a >= 22 || a < 3 ? 6 : 2.5) * H; /* balada vara a noite */ if (t[1]) { const b = at(t[1], t[1][3] ?? last[last.length - 1]!); end = base + b * H; while (end <= start) end += DAY; if (end - start > 14 * H) end = start + 2.5 * H; }
  return { start, end };
}
/** Duas buscas (geral e shows), mais até 4 para descobrir onde ficam locais novos (20 na primeira vez). Os lugares ficam guardados. */
export async function serpEvents(get: Fetcher, key: string, city: string, spots: Record<string, Spot>, now = Date.now(), lookups = Object.keys(spots).length ? 4 : 20): Promise<CityEvent[]> {
  const call = async (u: string) => { const j = JSON.parse(await get(u + '&api_key=' + encodeURIComponent(key))); if (j.error && !/hasn't returned any results/i.test(j.error)) throw new Error(/api key/i.test(j.error) ? '401' : 'SerpApi'); return j; };
  const search = (q: string) => call(`https://serpapi.com/search.json?engine=google_events&hl=en&gl=br&q=${encodeURIComponent(q + ' in ' + city)}`);
  const res = await search('Events'), shows = await search('Concerts').catch(() => ({})), hub = res.events_map?.gps_coordinates ?? shows.events_map?.gps_coordinates, out: CityEvent[] = []; let left = lookups;
  const near = (lat: number, lng: number) => !hub || Math.hypot(lat - hub.latitude, lng - hub.longitude) < 0.8; // nome igual em outra cidade não vale
  const list = ([...(res.events_results ?? []), ...(shows.events_results ?? [])] as any[]).map((e) => ({ e, w: parseWhen(e.date?.when ?? '', now) })).sort((a, b) => (a.w?.start ?? 0) - (b.w?.start ?? 0));
  for (const { e, w } of list) {
    const venue = e.venue?.name ?? e.address?.[0] ?? ''; if (!w || !venue || !e.title) continue;
    const known = findVenue(venue), v = known && near(known.lat, known.lng) ? known : undefined; let p: Spot | undefined = v ? [v.lat, v.lng] : spots[venue]; const link: string = e.event_location_map?.serpapi_link ?? '';
    if (p === undefined && left > 0 && link.startsWith('https://serpapi.com/search.json?')) { left--; try { const g = await call(link), c = (g.place_results ?? g.local_results?.[0])?.gps_coordinates; p = spots[venue] = c ? [c.latitude, c.longitude] : null; } catch { /* tenta de novo amanhã */ } }
    if (p && near(p[0], p[1])) out.push({ id: 'sr' + slug(e.title + venue) + w.start, name: e.title, venue: v?.name ?? venue, lat: p[0], lng: p[1], ...w, size: v?.size || 600, source: 'Google Eventos', link: e.ticket_info?.[0]?.link });
  }
  return out;
}
