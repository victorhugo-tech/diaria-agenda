/** Leitores das fontes de eventos. Funcionam no app e no coletor (Node); só guardam fatos: nome, local, horário e link. */
import { dayId } from './model.ts';
export { dayId };
import { findVenue } from './venues.ts';

export interface CityEvent { id: string; name: string; venue: string; lat: number; lng: number; start: number; end: number; size: number; source: string; link?: string; /** o site não informa a hora */ approx?: boolean }
export type Fetcher = (url: string) => Promise<string>;
const H = 3600e3, MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const ENT: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ndash: '–', mdash: '—', ccedil: 'ç', Ccedil: 'Ç', atilde: 'ã', Atilde: 'Ã', otilde: 'õ', Otilde: 'Õ', aacute: 'á', Aacute: 'Á', eacute: 'é', Eacute: 'É', iacute: 'í', Iacute: 'Í', oacute: 'ó', Oacute: 'Ó', uacute: 'ú', Uacute: 'Ú', agrave: 'à', Agrave: 'À', acirc: 'â', Acirc: 'Â', ecirc: 'ê', Ecirc: 'Ê', ocirc: 'ô', Ocirc: 'Ô', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’' };
export const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m);
export const plain = (h: string) => decode(h.replace(/<(script|style|template)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
/** Brasília é UTC-3 o ano todo; independe do fuso de quem coleta. */
export const br = (y: number, m: number, d: number, h: number, min = 0) => Date.UTC(y, m, d, h + 3, min);
/** A agenda não traz o ano: usa a próxima vez que a data acontece. */
export function nextDate(d: number, m: number, h: number, min: number, now: number): number {
  const y = new Date(now - 3 * H).getUTCFullYear(), t = br(y, m, d, h, min);
  return t < now - 60 * 24 * H ? br(y + 1, m, d, h, min) : t;
}
export const month = (s: string) => MONTHS.indexOf(s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().slice(0, 3));
export const slug = (s: string) => s.replace(/^https?:\/\/[^/]+/, '').replace(/[^\w-]+/g, '_');

const LEAGUES = ['bra.1', 'bra.2', 'bra.copa_do_brazil', 'bra.camp.paulista', 'bra.camp.carioca', 'bra.camp.mineiro', 'bra.camp.gaucho', 'conmebol.libertadores', 'conmebol.sudamericana'];
export async function football(day: number, get: Fetcher): Promise<CityEvent[]> {
  const out: CityEvent[] = []; let ok = 0;
  // O dia da fonte segue outro fuso: jogo tarde da noite pode cair no vizinho.
  const dates = [dayId(day), dayId(day + 24 * H)].map((d) => d.replace(/-/g, ''));
  await Promise.all(LEAGUES.map(async (l) => {
    for (const d of dates) {
      let j: any; try { j = JSON.parse(await get(`https://site.api.espn.com/apis/site/v2/sports/soccer/${l}/scoreboard?dates=${d}`)); ok++; } catch { continue; }
      for (const e of j.events ?? []) {
        const c = e.competitions?.[0], start = Date.parse(e.date), v = findVenue(c?.venue?.fullName ?? '');
        if (!v || !Number.isFinite(start) || dayId(start) !== dayId(day) || /postponed|canceled/i.test(e.status?.type?.name ?? '')) continue;
        const team = (w: string) => c.competitors?.find((x: any) => x.homeAway === w)?.team?.displayName;
        out.push({ id: 'f' + e.id, name: team('home') && team('away') ? `${team('home')} x ${team('away')}` : e.name, venue: v.name, lat: v.lat, lng: v.lng, start, end: start + 2 * H, size: v.size || 15000, source: 'Futebol' });
      }
    }
  }));
  if (ok < LEAGUES.length) throw new Error('futebol'); // mais da metade falhou: não trata como "sem jogos"
  return out;
}

const at = (name: string) => { const v = findVenue(name); if (!v) throw new Error('local ' + name); return { venue: v.name, lat: v.lat, lng: v.lng, size: v.size || 8000 }; };

export function parseUnimed(html: string, now: number): CityEvent[] {
  return html.split('<li data-lg-reveal').slice(1).flatMap((li): CityEvent[] => {
    const m = plain('<' + li).match(/\b(?:dom|seg|ter|qua|qui|sex|s[áa]b)\w*\.?\s+(\d{1,2})\s+([a-zç]{3})\w*\s+(.+?)\s+(\d{1,2}):(\d{2})/i), link = li.match(/href="([^"]*\/show\/[^"]*)"/)?.[1];
    if (!m || !link || month(m[2]) < 0) return [];
    const start = nextDate(+m[1], month(m[2]), +m[4], +m[5], now);
    return [{ id: 'un' + slug(link), name: m[3], ...at('Espaço Unimed'), start, end: start + 3 * H, source: 'Espaço Unimed', link }];
  });
}
export async function espacoUnimed(get: Fetcher, now = Date.now()) { const e = parseUnimed(await get('https://www.espacounimed.com.br/agenda/'), now); if (!e.length) throw new Error('página mudou'); return e; }

export function parseTokio(html: string, now: number): CityEvent[] {
  const seen = new Set<string>();
  return html.split('esg-entry-content').slice(1).flatMap((b): CityEvent[] => {
    const spans = [...b.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((m) => plain(m[1])).filter(Boolean), link = b.match(/href="(https:\/\/www\.tokiomarinehall\.com\.br\/[^"]+)"/)?.[1];
    const m = spans.join(' | ').match(/(\d{1,2})º? de ([a-zç]+),? às (\d{1,2})[h:](\d{2})?/i);
    if (!m || !link || month(m[2]) < 0) return [];
    const start = nextDate(+m[1], month(m[2]), +m[3], +(m[4] ?? 0), now), id = 'tk' + slug(link) + start;
    if (seen.has(id)) return []; seen.add(id);
    return [{ id, name: spans[0], ...at('Tokio Marine Hall'), start, end: start + 3 * H, source: 'Tokio Marine Hall', link }];
  });
}
export async function tokioMarine(get: Fetcher, now = Date.now()) { const e = parseTokio(await get('https://www.tokiomarinehall.com.br/'), now); if (!e.length) throw new Error('página mudou'); return e; }

export function parseMapas(json: string, host: string, source: string): CityEvent[] {
  return (JSON.parse(json) as any[]).flatMap((e): CityEvent[] => {
    const lat = Number(e.space?.location?.latitude), lng = Number(e.space?.location?.longitude);
    const p = `${e.starts_on} ${e.starts_at}`.match(/(\d+)-(\d+)-(\d+) (\d+):(\d+)/), q = String(e.ends_at).match(/(\d+):(\d+)/);
    if (!lat || !lng || !p || !q || e.starts_at === e.ends_at) return []; // sem duração = cadastro incompleto
    const start = br(+p[1], +p[2] - 1, +p[3], +p[4], +p[5]); let end = br(+p[1], +p[2] - 1, +p[3], +q[1], +q[2]); if (end <= start) end += 24 * H;
    return [{ id: 'mc' + host + e.occurrence_id + e.starts_on, name: e.name, venue: e.space.name, lat, lng, start, end, size: 500, source, link: `https://${host}/evento/${e.event_id}/` }];
  });
}
export async function ceara(day: number, get: Fetcher, days = 1) {
  const h = 'mapacultural.secult.ce.gov.br';
  return parseMapas(await get(`https://${h}/api/event/findOccurrences?@from=${dayId(day)}&@to=${dayId(day + (days - 1) * 24 * H)}&@select=id,name&space:@select=name,location`), h, 'Mapa Cultural do Ceará');
}

export function parseUhuu(html: string, link: string): CityEvent[] {
  const t = plain(html), head = t.slice(0, t.indexOf('Ver localiza') + 1 || 3000), name = plain(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '').replace(/ - \d{1,2} de .*$/, '').replace(/\s*[|–-]\s*Uhuu.*$/i, '');
  const g = html.match(/(-\d{1,2}\.\d{4,})\s*,\s*(-\d{2}\.\d{4,})/), venue = plain(html.match(/id="pageEventLocal"[^>]*>([\s\S]*?)<\/strong>/)?.[1] ?? '') || undefined;
  const known = findVenue(venue ?? ''), lat = g ? +g[1] : known?.lat, lng = g ? +g[2] : known?.lng;
  if (!name || !lat || !lng) return [];
  const seen = new Set<number>();
  return [...head.matchAll(/(\d{1,2}) de ([A-Za-zç]+) de (\d{4}) às (\d{1,2}):(\d{2})/g), ...[...t.matchAll(/(\d{2})\/(\d{2})\/(\d{4}) (\d{1,2}):(\d{2})/g)]].flatMap((m): CityEvent[] => {
    const mo = /^\d/.test(m[2]) ? +m[2] - 1 : month(m[2]), start = br(+m[3], mo, +m[1], +m[4], +m[5]);
    if (mo < 0 || seen.has(start)) return []; seen.add(start);
    return [{ id: 'uh' + slug(link) + start, name, venue: venue ?? 'Ver no site', lat, lng, start, end: start + 2.5 * H, size: known?.size || 1500, source: 'Uhuu', link }];
  });
}

/** Lê o schema.org/Event da página do evento (Sympla e Ticket360). Fontes desligadas por padrão: ver coletor/README.md. */
export function parseSchema(html: string, link: string, source: string): CityEvent[] {
  const t = plain(html);
  return [...html.matchAll(/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => { try { return [JSON.parse(m[1])].flat().flatMap((x: any) => x?.['@graph'] ?? [x]); } catch { return []; } })
    .filter((e: any) => [e?.['@type']].flat().some((x) => /Event$/.test(String(x)))).flatMap((e: any): CityEvent[] => {
      const p = [e.location].flat()[0], known = findVenue(p?.name ?? ''), lat = Number(p?.geo?.latitude) || known?.lat, lng = Number(p?.geo?.longitude) || known?.lng;
      const s = String(e.startDate), d = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/), h = t.match(/· (\d{1,2})h(\d{2})?/);
      if (!lat || !lng || !d || (!d[4] && !h)) return []; // sem lugar ou hora não ajuda o motorista
      const zoned = /T.*(Z|[+-]\d{2}:?\d{2})$/.test(s), start = zoned ? Date.parse(s) : br(+d[1], +d[2] - 1, +d[3], +(d[4] ?? h![1]), +(d[4] ? d[5] : h![2] ?? 0));
      return [{ id: source[0].toLowerCase() + slug(link), name: decode(e.name), venue: p.name, lat, lng, start, end: start + 3 * H, size: known?.size || 1500, source, link }];
    }).slice(0, 1);
}
export const symplaLinks = (html: string) => [...new Set([...html.matchAll(/href="(https:\/\/www\.sympla\.com\.br\/evento\/[^"?]+)/g)].map((m) => m[1]))];

export function parseEventbrite(html: string): CityEvent[] {
  const m = html.match(/__SERVER_DATA__\s*=\s*(\{[\s\S]*?\});?\s*(?:<\/script>|\n)/); if (!m) throw new Error('página mudou');
  return ((JSON.parse(m[1]).search_data?.events?.results ?? []) as any[]).flatMap((e): CityEvent[] => {
    const v = e.primary_venue, lat = Number(v?.address?.latitude), lng = Number(v?.address?.longitude), t = (d: string, h: string) => { const p = `${d} ${h}`.match(/(\d+)-(\d+)-(\d+) (\d+):(\d+)/); return p ? br(+p[1], +p[2] - 1, +p[3], +p[4], +p[5]) : NaN; };
    const start = t(e.start_date, e.start_time), end = t(e.end_date, e.end_time);
    if (!lat || !lng || !start || e.is_online_event || e.is_cancelled) return [];
    return [{ id: 'eb' + e.id, name: e.name, venue: v.name, lat, lng, start, end: end > start && end - start < 24 * H ? end : start + 3 * H, size: findVenue(v.name)?.size || 500, source: 'Eventbrite', link: e.url }];
  });
}

/** O mesmo evento em duas fontes: mesmo lugar (300 m) e quase a mesma hora. Fica o primeiro. */
/** Festa de Réveillon não acaba antes da virada: sem fim plausível, estima 4h da manhã. */
const newYear = (e: CityEvent) => { const d = new Date(e.start - 3 * H), z = br(d.getUTCFullYear() + 1, 0, 1, 2); return /r[ée]veillon/i.test(e.name) && d.getUTCMonth() === 11 && d.getUTCDate() === 31 && d.getUTCHours() >= 17 && e.end <= z ? { ...e, end: z + 2 * H } : e; };
export function merge(all: CityEvent[]): CityEvent[] {
  const out: CityEvent[] = [];
  for (const e of all.map(newYear)) if (!out.some((o) => o.id === e.id || (o.source !== e.source && Math.abs(o.start - e.start) <= H && Math.abs(o.lat - e.lat) < 0.003 && Math.abs(o.lng - e.lng) < 0.003))) out.push(e);
  return out.sort((a, b) => a.start - b.start);
}
