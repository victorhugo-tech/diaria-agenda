/** Agenda da Grande São Paulo, lida nos sites das próprias casas. Só fatos: nome, local, horário e link. */
import { br, dayId, decode, month, nextDate, plain, slug, type CityEvent, type Fetcher } from './agenda.ts';

const H = 3600e3, DAY = 24 * H;
type Place = Pick<CityEvent, 'venue' | 'lat' | 'lng' | 'size'>;
const P = {
  blue: { venue: 'Blue Note São Paulo', lat: -23.559, lng: -46.6602, size: 350 }, terra: { venue: 'Terra SP', lat: -23.6719, lng: -46.696, size: 6000 },
  audio: { venue: 'Audio', lat: -23.5284, lng: -46.6696, size: 3000 }, natura: { venue: 'Casa Natura Musical', lat: -23.568, lng: -46.6908, size: 700 },
  suhai: { venue: 'Suhai Music Hall', lat: -23.6785, lng: -46.6992, size: 9000 }, nubank: { venue: 'Nubank Parque (Allianz Parque)', lat: -23.5275, lng: -46.6785, size: 43000 },
  expo: { venue: 'São Paulo Expo', lat: -23.6449, lng: -46.6292, size: 20000 }, anhembi: { venue: 'Distrito Anhembi', lat: -23.5165, lng: -46.6452, size: 15000 },
  norte: { venue: 'Expo Center Norte', lat: -23.5103, lng: -46.6121, size: 15000 }, jazzb: { venue: 'JazzB', lat: -23.5448, lng: -46.6448, size: 200 }, osesp: { venue: 'Sala São Paulo', lat: -23.5342, lng: -46.6398, size: 1498 },
} satisfies Record<string, Place>;
/** "20h", "20h30", "20:30" */
const T = String.raw`(\d{1,2})\s?(?:h|:)(\d{2})?`, time = (t: string, label: string) => { const m = t.match(new RegExp(`(?:${label})\\s*:?\\s*${T}`, 'i')); return m && +m[1] < 24 ? +m[1] + +(m[2] ?? 0) / 60 : null; };
const title = (html: string) => plain(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
const uniq = (html: string, re: RegExp) => [...new Set([...html.matchAll(re)].map((m) => m[1]))];

/** Hora do show; se só há abertura (ou o show "começa" antes dela, erro comum), vale a abertura. */
function hours(t: string) {
  const open = time(t, 'abertura(?: da casa| dos port[õo]es)?'), show = time(t, 'in[íi]cio do show|hor[áa]rio do show|show');
  if (show !== null && (open === null || show >= open)) return { at: show, len: 2.5 }; if (show !== null && open !== null && show < 6 && open > 12) return { at: show + 24, len: 2.5 };
  return open === null ? null : { at: open, len: 5 };
}
function show(t: string, name: string, days: [number, number, number][], place: Place, source: string, link: string): CityEvent[] {
  const h = hours(t); if (!h || !name) return [];
  return days.filter(([, m]) => m >= 0 && m < 12).map(([y, m, d]) => { const start = br(y, m, d, 0) + h.at * H; return { id: 'sp' + slug(link) + dayId(start), name, ...place, start, end: start + h.len * H, source, link }; });
}
const slashes = (t: string): [number, number, number][] => [...new Map([...t.matchAll(/(\d{2})[/.](\d{2})[/.](20\d{2})/g)].map((m) => [m[0], [+m[3], +m[2] - 1, +m[1]] as [number, number, number]])).values()];

export function parseBlueNote(html: string, now: number): CityEvent[] {
  return html.split('fusion-post-cards-grid-column').slice(1).flatMap((c): CityEvent[] => {
    const [, link, name] = c.match(/href="(https:\/\/bluenotesp\.com\/shows\/[^"]+)" aria-label="([^"]+)"/) ?? [], m = plain('<' + c).match(/(\d{1,2}) ([a-z]{3}) ((?:\d{1,2}H(?:\d{2})?(?: e )?)+)/i); if (!link || !m || month(m[2]) < 0) return [];
    return [...m[3].matchAll(/(\d{1,2})H(\d{2})?/gi)].map((h) => { const start = nextDate(+m[1], month(m[2]), +h[1], +(h[2] ?? 0), now); return { id: 'bn' + slug(link) + start, name: decode(name), ...P.blue, start, end: start + 1.5 * H, source: 'Blue Note', link }; });
  });
}
export const parseTerra = (html: string, link: string) => { const t = plain(html), m = t.match(/Data (\d{1,2}) de ([a-zç]+) de (20\d{2})/i); return m ? show(t.slice(m.index, m.index! + 260), title(html).replace(/^[\d/ ]+/, '').replace(/\s*[–-]\s*Terra SP.*$/, ''), [[+m[3], month(m[2]), +m[1]]], P.terra, 'Terra SP', link) : []; };
export const parseAudio = (html: string, link: string, name: string) => { const t = plain(html), m = t.match(/Data \S+ - (\d{1,2}) de ([a-zç]+) (20\d{2}) Hora/i); return m ? show(t.slice(m.index, m.index! + 120), name, [[+m[3], month(m[2]), +m[1]]], P.audio, 'Audio', link) : []; };
export const parseNatura = (html: string, link: string, now: number) => { const t = plain(html), m = t.match(/Data:\s*(\d{2})\.(\d{2})(?:\.(20\d{2}))?/); if (!m) return []; const y = m[3] ? +m[3] : new Date(nextDate(+m[1], +m[2] - 1, 12, 0, now)).getUTCFullYear(); return show(t.slice(m.index, m.index! + 160), title(html).replace(/\s*[–-]\s*Casa Natura Musical.*$/, ''), [[y, +m[2] - 1, +m[1]]], P.natura, 'Casa Natura Musical', link); };
export const parseSuhai = (html: string, link: string) => { const t = plain(html), i = t.search(/ABERTURA DA CASA/i), head = t.slice(0, i).match(/Ingressos Ingressos .{0,120}/)?.[0] ?? ''; return i < 0 ? [] : show(t.slice(i, i + 120), title(html).replace(/ - Suhai.*$/, '').replace(/ - São Paulo.*$/, '').replace(/\s*(?:- )?\d{1,2}(?:\/| de | (?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez))[\s\S]*$/i, ''), slashes(head), P.suhai, 'Suhai Music Hall', link); };
/** O topo da página traz "sábado, 16/01 21:00", uma linha por data. */
export const parseNubank = (html: string, link: string, name: string, now: number): CityEvent[] => [...new Map([...plain(html).matchAll(/(?:feira|s[áa]bado|domingo|segunda|ter[çc]a|quarta|quinta|sexta),?\s+(\d{2})\/(\d{2})(?:\/\d{4})?,?\s+(\d{1,2})[:h](\d{2})/gi)].map((m) => { const start = nextDate(+m[1], +m[2] - 1, +m[3], +m[4], now); return [start, { id: 'sp' + slug(link) + dayId(start), name, ...P.nubank, start, end: start + 2.5 * H, source: 'Nubank Parque', link }]; })).values()];
export const parseJazzB = (html: string): CityEvent[] => plain(html).split('RESERVE SEU LUGAR').flatMap((b): CityEvent[] => {
  const m = b.match(/^(.*?)(\d{1,2}) de ([a-zç]+) de (20\d{2}) \S+ (\d{1,2}):(\d{2})\s*$/i); if (!m || month(m[3]) < 0) return [];
  const name = m[1].replace(/^.*Clube de jazz e musica instrumental/, '').trim().replace(/^(?:JAZZ VOCAL|LATIN JAZZ|MÚSICA TRADICIONAL CUBANA|ORGAN TRIO|TANGO)\s+/, ''), start = br(+m[4], month(m[3]), +m[2], +m[5], +m[6]);
  return name ? [{ id: 'jb' + start, name, ...P.jazzb, start, end: start + 2.5 * H, source: 'JazzB', link: 'https://www.jazzb.com.br/shows' }] : [];
});
export function parseOsesp(html: string): CityEvent[] {
  return html.split('<time class="date"').slice(1).flatMap((c): CityEvent[] => {
    const start = Date.parse(c.match(/datetime="([^"]+)"/)?.[1] ?? ''), id = c.match(/\/concerto\/(\d+)/)?.[1], name = plain(c.match(/<h\d[^>]*>([\s\S]*?)<\/h\d>/)?.[1] ?? ''), where = plain(c).match(/Local:\s*(.{4,40}?)\s*Data:/)?.[1] ?? '';
    if (!Number.isFinite(start) || !id || !name || !/Sala São Paulo|Motiva/.test(where)) return [];
    return [{ id: 'os' + id + start, name, ...P.osesp, start, end: start + 2 * H, source: 'Sala São Paulo', link: `https://salasaopaulo.art.br/salasp/pt/concerto/${id}` }];
  });
}

/** Feiras e desfiles duram dias: um evento por dia, com o horário daquele dia quando o site informa. */
export function fair(text: string, name: string, first: string, last: string, place: Place, source: string, link: string): CityEvent[] {
  const a = first.split('-').map(Number), out: CityEvent[] = [], from = br(a[0], a[1] - 1, a[2], 0), z = last.split('-').map(Number), to = Math.min(br(z[0], z[1] - 1, z[2], 0), from + 9 * DAY);
  const day = /(\d{1,2})(?:\/(\d{2})\b| de (janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))/gi, marks = [...text.matchAll(day)];
  const general = text.match(new RegExp(`Hor[áa]rio[^:]{0,20}:.{0,60}?${T}\\s*(?:às|as|a)\\s*${T}`, 'i'));
  for (let t = from; t <= to; t += DAY) {
    const x = new Date(t - 3 * H), d = x.getUTCDate(), m = x.getUTCMonth(); let best: number[] = [], range = false;
    marks.forEach((k, i) => {
      if (+k[1] !== d || (k[2] ? +k[2] - 1 : month(k[3])) !== m) return;
      const part = text.slice(k.index + k[0].length, Math.min(marks[i + 1]?.index ?? 1e9, k.index + 600)), r = part.slice(0, 40).match(new RegExp(`^\\D{0,12}${T}\\s*(?:às|as|a)\\s*${T}`)); if (range) return;
      const h = (r ? [[r[1], r[2]], [r[3], r[4]]] : [...part.matchAll(new RegExp(String.raw`\b${T}`, 'g'))].map((q) => [q[1], q[2]])).map(([p, q]) => +p + +(q ?? 0) / 60).filter((v) => v < 24); if (r) { best = h; range = true; } else if (h.length > best.length) best = h;
    });
    if (best.length === 1 && best[0] < 6) best = []; // hora solta de madrugada não é abertura
    let s = best[0], e = best[best.length - 1], approx = false;
    if (s === undefined && general) { s = +general[1] + +(general[2] ?? 0) / 60; e = +general[3] + +(general[4] ?? 0) / 60; range = true; }
    if (s === undefined) { s = 10; e = 19; range = approx = true; } if (e < s) e += 24; if (!range) e = best.length > 1 ? e + 1 : s + 5;
    out.push({ id: 'fe' + slug(link) + dayId(t + 12 * H), name, ...place, start: t + s * H, end: t + e * H, source, link, ...(approx && { approx }) });
  }
  return out;
}
/** Lista de eventos do calendário usado pelo São Paulo Expo e pelo Distrito Anhembi. */
export function parseCalendar(html: string) {
  return [...html.matchAll(/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].flatMap(([, x]) => { const g = (k: string) => [...x.matchAll(new RegExp(`"${k}":\\s*"([^"]*)"`, 'g'))].map((m) => m[1]), start = g('startDate')[0]; return start && /"Event"/.test(x) ? [{ start, end: g('endDate')[0] || start, link: g('url').find((u) => /^https/.test(u)) ?? '', name: decode(g('name').pop() ?? ''), room: decode(g('name')[0] ?? '') }] : []; });
}
export function parseCenterNorte(html: string): CityEvent[] {
  return html.split(/<h2[^>]*>/).slice(1).flatMap((sec) => {
    const y = plain('<h2>' + sec).match(/^[a-zç]+ (20\d{2})/i)?.[1]; if (!y) return [];
    return sec.split('<li').slice(1).flatMap((li) => {
      const name = plain(li.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? ''), link = 'https://www.expocenternorte.com.br' + (li.match(/href="(\/eventos\/[^"]+)"/)?.[1] ?? '/eventos'), m = [...plain('<li' + li).matchAll(/(\d{1,2})(?: de)?(?: ([a-zç]+))? (?:a|e) (\d{1,2})(?: de)? ([a-zç]+)/gi)].filter((q) => month(q[4]) >= 0).pop();
      if (!name || !m) return []; const mb = month(m[4]), ma = m[2] && month(m[2]) >= 0 ? month(m[2]) : mb, iso = (yy: number, mm: number, d: string) => `${yy}-${String(mm + 1).padStart(2, '0')}-${d.padStart(2, '0')}`;
      return fair('', name, iso(+y, ma, m[1]), iso(+y + (mb < ma ? 1 : 0), mb, m[3]), P.norte, 'Expo Center Norte', link);
    });
  });
}

type Source = (get: Fetcher, now: number, days: number) => Promise<CityEvent[]>;
/** Lê uma página por vez, para não pesar no site. Uma ou outra fora do ar não derruba a casa. */
async function each<L>(list: L[], read: (l: L) => Promise<CityEvent[]>) {
  const out: CityEvent[] = []; let bad = 0; for (const l of list) { try { out.push(...(await read(l))); } catch { bad++; } }
  if (bad > list.length / 2) throw new Error('fora do ar'); if (!out.length) throw new Error('página mudou'); return out;
}
const MAX = 14, some = (l: CityEvent[]) => { if (!l.length) throw new Error('página mudou'); return l; };
/** Endereços "26-12-nome": só os que caem no período. */
const soon = (now: number, days: number) => (u: string) => { const m = u.match(/\/(\d{2})-(\d{2})-/); if (!m) return true; const t = nextDate(+m[1], +m[2] - 1, 23, 0, now); return t > now - DAY && t < now + days * DAY; };
const calendar = (list: string, source: string, place: (room: string) => Place): Source => async (get, now, days) => {
  const near = parseCalendar(await get(list)).filter((e) => e.link && Date.parse(e.end) > now - DAY && Date.parse(e.start) < now + days * DAY);
  return near.length ? each(near.slice(0, MAX), async (e) => fair(plain(await get(e.link)), e.name, e.start, e.end, place(e.room), source, e.link)) : [];
};
export const SAMPA: Record<string, Source> = {
  'Nubank Parque': async (get, now) => { const h = await get('https://nubankparque.com/'), l = [...h.matchAll(/event_dates\.default[\s\S]{0,2500}?<h\d[^>]*><a href="(https:\/\/nubankparque\.com\/[^"]+)">([\s\S]*?)<\/a>/g)].map((m) => [m[1], plain(m[2])]); return each([...new Map(l.map((x) => [x[0], x])).values()].slice(0, MAX), async ([u, n]) => parseNubank(await get(u), u, n, now)); },
  'Suhai Music Hall': async (get) => each(uniq(await get('https://suhaimusichall.com.br/eventos/'), /href="(https:\/\/suhaimusichall\.com\.br\/evento\/[^"]+)"/g).slice(0, MAX), async (u) => parseSuhai(await get(u), u)),
  'Terra SP': async (get, now, days) => { const l = uniq(await get('https://terrasp.com/programacao/'), /href="(https:\/\/terrasp\.com\/eventos\/[^"]+)"/g); if (!l.length) throw new Error('página mudou'); const n = l.filter(soon(now, days)).slice(0, MAX); return n.length ? each(n, async (u) => parseTerra(await get(u), u)) : []; },
  Audio: async (get) => each([...new Map([...(await get('https://audiosp.com.br/')).matchAll(/<a href="(\d+-[^"/]+)" class="ItemBanner"[\s\S]*?<h1>([\s\S]*?)<\/h1>/g)].map((m) => [m[1], plain(m[2].replace(/<div>[\s\S]*<\/div>/, ' '))])).entries()].slice(0, MAX), async ([u, n]) => parseAudio(await get('https://audiosp.com.br/' + u), 'https://audiosp.com.br/' + u, n)),
  'Casa Natura Musical': async (get, now) => each(uniq(await get('https://casanaturamusical.com.br/'), /href="(https:\/\/casanaturamusical\.com\.br\/eventos\/[^"]+)"/g).slice(0, MAX), async (u) => parseNatura(await get(u), u, now)),
  'Blue Note': async (get, now) => some(parseBlueNote(await get('https://bluenotesp.com/shows/'), now)),
  JazzB: async (get) => some(parseJazzB(await get('https://www.jazzb.com.br/'))),
  'Sala São Paulo': async (get) => some(parseOsesp(await get('https://salasaopaulo.art.br/salasp/pt/programacao-ingressos'))),
  'São Paulo Expo': calendar('https://www.saopauloexpo.com.br/pt/agenda-de-eventos/', 'São Paulo Expo', () => P.expo),
  'Distrito Anhembi': calendar('https://distritoanhembi.com.br/agenda/', 'Distrito Anhembi', (room) => (/samb/i.test(room) ? { ...P.anhembi, venue: 'Sambódromo do Anhembi', size: 25000 } : P.anhembi)),
  'Expo Center Norte': async (get) => some(parseCenterNorte(await get('https://www.expocenternorte.com.br/eventos'))),
};
