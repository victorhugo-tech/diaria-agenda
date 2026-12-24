import venuesRaw from './venues.json' with { type: 'json' };
import venuesExtra from './venues-extra.json' with { type: 'json' };

export interface Venue { name: string; lat: number; lng: number; size: number; alt: string }
type Row = [string, number, number, number, string];
const toVenue = ([name, lat, lng, size, alt]: Row): Venue => ({ name, lat, lng, size, alt });
const extra = (venuesExtra as Row[]).map(toVenue);
/** Os revisados à mão vêm primeiro e substituem o registro do mesmo lugar. */
export const VENUES: Venue[] = [...extra, ...(venuesRaw as Row[]).map(toVenue).filter((v) => !extra.some((e) => Math.abs(e.lat - v.lat) < 0.0015 && Math.abs(e.lng - v.lng) < 0.0015))];
export const venueLabel = (v: Venue) => (extra.includes(v) ? v.name : v.alt.split(';')[0] || v.name);

const key = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\b(estadio|arena|stadium|do|da|de|the|municipal|governador|jornalista|doutor|dr)\b/g, ' ').replace(/\s+/g, ' ').trim();
const names = (v: Venue) => [v.name, ...v.alt.split(';')].map(key).filter((n) => n.length > 2);
/** Só aceita nome igual ou contido: "Vibra São Paulo" não pode virar "Arena de São Paulo". */
export function findVenue(q: string): Venue | undefined {
  const k = key(q); if (k.length < 3) return;
  return VENUES.find((v) => names(v).includes(k)) ?? VENUES.filter((v) => names(v).some((n) => ` ${n} `.includes(` ${k} `))).sort((a, b) => b.size - a.size)[0];
}
/** Sugestões para digitar; as da cidade que está no mapa vêm antes. */
export function searchVenues(q: string, near?: { lat: number; lng: number }): Venue[] {
  const k = key(q); if (k.length < 2) return [];
  const far = (v: Venue) => (near && Math.hypot(v.lat - near.lat, v.lng - near.lng) > 0.7 ? 1 : 0);
  return VENUES.filter((v) => names(v).some((n) => n.includes(k))).sort((a, b) => far(a) - far(b) || b.size - a.size).slice(0, 6);
}
