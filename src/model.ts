export type AppId = 'uber' | '99' | 'outro';
export interface Line { t: string; x: number; y: number; w: number; h: number }
export interface Ride {
  id: string; app: AppId; category: string; cents: number; km: number; min: number;
  from: string; to: string; start: number; end: number;
  status: 'ok' | 'maybe'; image?: string; lines?: Line[]; edited?: boolean; ongoing?: boolean;
}
export type ExpenseKind = 'combustivel' | 'alimentacao' | 'pedagio' | 'manutencao' | 'outro';
export interface Expense { id: string; kind: ExpenseKind; cents: number; note: string; at: number }
export interface Day {
  id: string; start: number; end?: number; rides: Ride[]; expenses: Expense[];
  removed: string[]; km?: number; /** km digitado à mão, substitui o GPS */ kmManual?: number; demo?: boolean;
}
export interface Settings { handle: string; blur: boolean; hd: boolean; tmKey: string; feed: string; /** link ou ID de uma agenda pública do Google */ gcal?: string; city?: { lat: number; lng: number } }
export interface State { days: Day[]; settings: Settings; events: ManualEvent[] }
export interface ManualEvent { id: string; name: string; venue: string; lat: number; lng: number; start: number; end: number; size: number }

export const EXPENSES: Record<ExpenseKind, [string, string]> = {
  combustivel: ['Combustível', 'PARADA PARA ABASTECER'],
  alimentacao: ['Alimentação', 'PAUSA PRA COMER'],
  pedagio: ['Pedágio', 'PEDÁGIO'],
  manutencao: ['Manutenção', 'MANUTENÇÃO'],
  outro: ['Outro', 'GASTO DO DIA'],
};
export const APP_NAME: Record<AppId, string> = { uber: 'Uber', '99': '99', outro: 'Outro' };

export const brl = (c: number) => (c < 0 ? '−' : '') + 'R$ ' + (Math.abs(Math.round(c)) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const kmf = (k: number) => k.toLocaleString('pt-BR', { maximumFractionDigits: k < 100 ? 1 : 0 }) + ' km';
export const hhmm = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const dayId = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** "100", "100,06", "1.234,50" -> centavos; NaN se inválido */
export function parseMoney(s: string): number {
  let t = s.replace(/[^\d.,]/g, '');
  if (!/\d/.test(t)) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return Math.round(Number(t) * 100);
}
/** Hora digitada, na data do dia de trabalho (que pode passar da meia-noite). */
export function timeOnDay(hm: string, dayStart: number): number {
  const [h, m] = hm.split(':').map(Number);
  const d = new Date(dayStart); d.setHours(h, m, 0, 0);
  if (d.getTime() < dayStart - 6 * 3600e3) d.setDate(d.getDate() + 1);
  return d.getTime();
}
export function totals(d: Day) {
  const rides = d.rides.filter((r) => r.status === 'ok');
  const gross = rides.reduce((s, r) => s + r.cents, 0);
  const costs = d.expenses.reduce((s, e) => s + e.cents, 0);
  const km = d.kmManual ?? d.km ?? 0;
  return { rides, gross, costs, net: gross - costs, km, hours: Math.max(0, (d.end ?? Date.now()) - d.start) / 3600e3 };
}
