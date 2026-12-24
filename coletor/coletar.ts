// node coletor/coletar.ts [dias=7] -> coletor/agenda.json
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { SAMPA } from '../src/sampa.ts';
import { serpEvents } from '../src/serp.ts';
import { ceara, espacoUnimed, football, merge, parseEventbrite, parseSchema, parseUhuu, symplaLinks, tokioMarine, type CityEvent, type Fetcher } from '../src/agenda.ts';

const days = Number(process.argv[2] ?? 7), OUT = new URL('./agenda.json', import.meta.url), now = Date.now(), DAY = 864e5;
const get: Fetcher = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'DiariaAgenda/0.1 (coletor de agenda de eventos)', 'Accept-Language': 'pt-BR' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(String(r.status)); return r.text();
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function pages(sitemap: string, pick: RegExp, parse: (h: string, u: string) => CityEvent[]) {
  return visit([...(await get(sitemap)).matchAll(/<loc>([^<]*)/g)].map((m) => m[1]).filter((u) => pick.test(u)), parse);
}
async function visit(urls: string[], parse: (h: string, u: string) => CityEvent[]) {
  let bad = 0; const out: CityEvent[] = [];
  const queue = [...urls]; // duas páginas por vez, com pausa, para não pesar no site
  await Promise.all([0, 1].map(async () => { for (let u; (u = queue.shift()); ) { try { out.push(...parse(await get(u), u)); } catch { bad++; } await wait(400); } }));
  if (bad > urls.length / 3) throw new Error(`${bad} de ${urls.length} páginas falharam`); return out;
}
const sources: Record<string, () => Promise<CityEvent[]>> = {
  Futebol: async () => { const o: CityEvent[] = []; for (let i = 0; i < days; i++) o.push(...(await football(now + i * DAY, get))); return o; },
  'Espaço Unimed': () => espacoUnimed(get), 'Tokio Marine Hall': () => tokioMarine(get), 'Mapa Cultural do Ceará': () => ceara(now, get, days),
  Uhuu: () => pages('https://uhuu.com/sitemap.xml', /\/evento\//, parseUhuu),
  ...Object.fromEntries(Object.entries(SAMPA).map(([n, f]) => [n, () => f(async (u) => { const h = await get(u); await wait(300); return h; }, now, days)])),
};
// Fontes que dependem de autorização: ligue em coletor/fontes.json (ver README).
const cfg = JSON.parse(readFileSync(new URL('./fontes.json', import.meta.url), 'utf8')) as { sympla: boolean; eventbrite: boolean; ticket360: boolean; serpapi: string[]; cidades: string[] };
if (cfg.ticket360) sources.Ticket360 = () => pages('https://www.ticket360.com.br/sitemap/eventos.xml', /\/evento\//, (h, u) => parseSchema(h, u, 'Ticket360'));
if (cfg.sympla) sources.Sympla = async () => {
  const links = new Set<string>();
  for (const city of cfg.cidades) { symplaLinks(await get(`https://www.sympla.com.br/eventos/${city}`)).forEach((u) => links.add(u)); await wait(400); }
  return visit([...links], (h, u) => parseSchema(h, u, 'Sympla'));
};
if (cfg.eventbrite) sources.Eventbrite = async () => {
  const out: CityEvent[] = [];
  for (const city of cfg.cidades) { out.push(...parseEventbrite(await get(`https://www.eventbrite.com.br/d/brazil--${city.replace(/-[a-z]{2}$/, '')}/all-events/`))); await wait(400); }
  return out;
};

// Eventos do Google: a chave fica em coletor/.env (ou nos segredos do GitHub), nunca no código nem no app.
const ENV = new URL('./.env', import.meta.url), SPOTS = new URL('./lugares.json', import.meta.url); if (existsSync(ENV)) process.loadEnvFile(ENV);
const key = process.env.SERPAPI_KEY?.trim();
if (key) sources['Google Eventos'] = async () => {
  const m = (existsSync(SPOTS) ? JSON.parse(readFileSync(SPOTS, 'utf8')) : { at: 0, spots: {} }) as { at: number; spots: Record<string, [number, number] | null> };
  if (now - m.at < 20 * 3600e3) return old.filter((e) => e.source === 'Google Eventos'); // uma vez por dia, para a cota durar o mês
  const out: CityEvent[] = []; try { for (const c of cfg.serpapi) out.push(...(await serpEvents(get, key, c, m.spots, now, Number(process.env.SERPAPI_LOCAIS) || undefined))); m.at = now; } finally { writeFileSync(SPOTS, JSON.stringify(m)); }
  return out;
};

const PUBLIC = new URL('../public/agenda.json', import.meta.url);
const old: CityEvent[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).events : [];
const status: Record<string, string> = {};
const lists = await Promise.all(Object.entries(sources).map(async ([n, f]) => {
  try { const l = await f(); status[n] = `${l.length} eventos`; return l; }
  catch (e) { const keep = old.filter((x) => x.source === n); status[n] = `falhou (${(e as Error).message}); mantidos ${keep.length} da última vez`; return keep; }
}));
const events = merge(lists.flat()).filter((e) => e.end > now - 6 * 3600e3 && e.start < now + days * DAY);
console.log(status, `\n${events.length} eventos nos próximos ${days} dias`);
if (!events.length) { console.error('Nada coletado: arquivo anterior mantido.'); process.exit(1); }
const json = JSON.stringify({ at: now, status, events }, null, 1);
writeFileSync(OUT, json); mkdirSync(new URL('.', PUBLIC), { recursive: true }); writeFileSync(PUBLIC, json);
