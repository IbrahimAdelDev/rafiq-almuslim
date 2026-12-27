/** محرّك الحسابات: دوال صافية بدون واجهة، كل التواريخ 'YYYY-MM-DD' والشهور 'YYYY-MM'. */
export type Kind = 'in' | 'out' | 'save';
export type LinkType = 'source' | 'bill' | 'debt' | 'circle' | 'goal' | 'holding';
export interface Tx { id: string; k: Kind; amt: number; date: string; cat: string; note?: string; link?: { t: LinkType; id: string; per?: string } }
/** دخل مستمر، قيمته ممكن تختلف من شهر لشهر */
export interface Source { id: string; name: string; expected: number; from: string; stopped?: boolean }
export interface Bill { id: string; name: string; amt: number; every: 'm' | 'y' | 'o'; date: string; stopped?: boolean }
export interface Debt { id: string; name: string; total: number; start: string; due: string }
/** جمعية: turn = ترتيب القبض (1 = أول شهر) */
export interface Circle { id: string; name: string; monthly: number; months: number; start: string; turn: number }
export interface Goal { id: string; name: string; target: number; scope: 'm' | 'y' | 'l'; per?: string; due?: string }
/** استثمار أو تحويش. الذهب بيتقيّم بالجرام والعيار، والباقي بآخر قيمة كتبها المستخدم */
export interface Holding { id: string; type: 'gold' | 'estate' | 'cash' | 'other'; name: string; cost: number; date: string; grams?: number; karat?: number; value?: number }
export interface Fin { currency: string; opening: number; limit: number; tx: Tx[]; sources: Source[]; bills: Bill[]; debts: Debt[]; circles: Circle[]; goals: Goal[]; holdings: Holding[] }
export const EMPTY: Fin = { currency: 'ج.م', opening: 0, limit: 0, tx: [], sources: [], bills: [], debts: [], circles: [], goals: [], holdings: [] };

const p2 = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const ym = (date: string) => date.slice(0, 7);
const idx = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;
const fromIdx = (i: number) => `${Math.floor(i / 12)}-${p2((i % 12) + 1)}`;
export const addMonths = (m: string, n: number) => fromIdx(idx(m) + n);
export const monthsBetween = (a: string, b: string) => idx(b) - idx(a);
export const daysIn = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
/** يوم الاستحقاق داخل الشهر (31 تبقى آخر يوم في الشهور القصيرة) */
const dayOf = (m: string, day: number) => `${m}-${p2(Math.min(day, daysIn(m)))}`;
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const sum = (l: Tx[], f: (t: Tx) => boolean) => r2(l.reduce((a, t) => (f(t) ? a + t.amt : a), 0));
const linked = (f: Fin, t: LinkType, id: string, per?: string) => sum(f.tx, (x) => x.link?.t === t && x.link.id === id && (per === undefined || x.link.per === per));

/** المبلغ من كتابة المستخدم: يقبل الأرقام العربية والفواصل */
export function parseAmount(s: string): number {
  const v = s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0)).replace(/٫/g, '.').replace(/[,٬،\s]/g, '');
  return /^\d*\.?\d+$|^\d+\.$/.test(v) ? r2(Number(v)) : NaN;
}

export interface Totals { inc: number; out: number; save: number; net: number }
export function totals(f: Fin, prefix: string): Totals {
  const g = (k: Kind) => sum(f.tx, (t) => t.k === k && t.date.startsWith(prefix));
  const inc = g('in'), out = g('out'), save = g('save');
  return { inc, out, save, net: r2(inc - out - save) };
}
export const balance = (f: Fin) => { const t = totals(f, ''); return r2(f.opening + t.net); };

/** متوسط آخر 3 شهور فيها قبض فعلي، ولو مفيش نرجع للمبلغ المتوقع */
export function estimate(f: Fin, s: Source, month: string): number {
  const got: number[] = [];
  for (let i = 1; i <= 12 && got.length < 3; i++) { const v = linked(f, 'source', s.id, addMonths(month, -i)); if (v > 0) got.push(v); }
  return got.length ? r2(got.reduce((a, b) => a + b, 0) / got.length) : s.expected;
}

export interface Due { type: 'bill' | 'debt' | 'circle'; id: string; per: string; name: string; amt: number; date: string; paid: boolean; late: boolean }
export const debtLeft = (f: Fin, d: Debt) => Math.max(0, r2(d.total - linked(f, 'debt', d.id)));
/** القسط المطلوب في شهر معيّن حتى يخلص الدين في ميعاده */
export function debtInstallment(f: Fin, d: Debt, month: string): number {
  const before = sum(f.tx, (t) => t.link?.t === 'debt' && t.link.id === d.id && ym(t.date) < month);
  const left = Math.max(0, d.total - before), n = Math.max(1, monthsBetween(month, ym(d.due)) + 1);
  return r2(left / n);
}
/** كل المطلوب دفعه في الشهر، ومعاه المتأخر من الشهور السابقة */
export function dues(f: Fin, month: string, today: string): Due[] {
  const o: Due[] = [], day = (s: string) => Number(s.slice(8, 10));
  const push = (type: Due['type'], id: string, per: string, name: string, amt: number, date: string, paidAmt: number, inMonth: boolean) => {
    const left = r2(amt - paidAmt), paid = left <= 0.009;
    if (!inMonth && paid) return;
    o.push({ type, id, per, name, amt: paid ? amt : left, date, paid, late: !paid && date < today });
  };
  for (const b of f.bills) {
    if (b.every === 'o') { const m = ym(b.date); if (m <= month && !(b.stopped && !linked(f, 'bill', b.id, m))) push('bill', b.id, m, b.name, b.amt, b.date, linked(f, 'bill', b.id, m), m === month); continue; }
    const step = b.every === 'm' ? 1 : 12, n = monthsBetween(ym(b.date), month);
    for (let i = Math.max(0, n - 12); i <= n; i++) {
      if (i % step) continue;
      const m = addMonths(ym(b.date), i), paid = linked(f, 'bill', b.id, m);
      if (b.stopped && !paid) continue;
      push('bill', b.id, m, b.name, b.amt, dayOf(m, day(b.date)), paid, m === month);
    }
  }
  for (const c of f.circles) {
    const n = monthsBetween(ym(c.start), month);
    for (let i = 0; i <= Math.min(n, c.months - 1); i++) { const m = addMonths(ym(c.start), i); push('circle', c.id, m, c.name, c.monthly, dayOf(m, day(c.start)), sum(f.tx, (t) => t.k === 'out' && t.link?.t === 'circle' && t.link.id === c.id && t.link.per === m), m === month); }
  }
  for (const d of f.debts) {
    if (ym(d.start) > month) continue;
    const paidNow = sum(f.tx, (t) => t.link?.t === 'debt' && t.link.id === d.id && ym(t.date) === month), need = debtInstallment(f, d, month);
    if (need <= 0) continue;
    const date = ym(d.due) <= month ? d.due : dayOf(month, day(d.due));
    push('debt', d.id, month, d.name, need, date, paidNow, true);
  }
  return o.sort((a, b) => Number(a.paid) - Number(b.paid) || a.date.localeCompare(b.date));
}
export const circleTotal = (c: Circle) => r2(c.monthly * c.months);
export const circleMonth = (c: Circle) => addMonths(ym(c.start), c.turn - 1);
export const circleGot = (f: Fin, c: Circle) => sum(f.tx, (t) => t.k === 'in' && t.link?.t === 'circle' && t.link.id === c.id);
export const circlePaid = (f: Fin, c: Circle) => sum(f.tx, (t) => t.k === 'out' && t.link?.t === 'circle' && t.link.id === c.id);

export const goalSaved = (f: Fin, g: Goal) => linked(f, 'goal', g.id);
export const goalLeft = (f: Fin, g: Goal) => Math.max(0, r2(g.target - goalSaved(f, g)));
/** المطلوب توفيره هذا الشهر للهدف */
export function goalNeed(f: Fin, g: Goal, month: string): number {
  const now = sum(f.tx, (t) => t.link?.t === 'goal' && t.link.id === g.id && ym(t.date) === month), before = goalSaved(f, g) - now, left = Math.max(0, g.target - before);
  let end: string | null = null;
  if (g.scope === 'm') end = g.per ?? month; else if (g.scope === 'y') end = `${g.per ?? month.slice(0, 4)}-12`; else if (g.due) end = ym(g.due);
  if (!end || (g.scope !== 'l' && end < month)) return 0;
  return Math.max(0, r2(left / Math.max(1, monthsBetween(month, end) + 1) - now));
}

export type State = 'empty' | 'good' | 'warn' | 'danger';
export interface Verdict { state: State; title: string; notes: string[]; expectedIn: number; dueLeft: number; goalNeed: number; leftover: number; cashEnd: number; perDay: number; balance: number }
export function verdict(f: Fin, today: string, money: (n: number) => string): Verdict {
  const month = ym(today), t = totals(f, month), cash = balance(f), d = Number(today.slice(8, 10)), daysLeft = daysIn(month) - d + 1;
  let expectedIn = 0;
  for (const s of f.sources) if (!s.stopped && ym(s.from) <= month) expectedIn += Math.max(0, estimate(f, s, month) - linked(f, 'source', s.id, month));
  for (const c of f.circles) if (circleMonth(c) <= month) expectedIn += Math.max(0, circleTotal(c) - circleGot(f, c));
  const list = dues(f, month, today), open = list.filter((x) => !x.paid), dueLeft = r2(open.reduce((a, x) => a + x.amt, 0));
  const need = r2(f.goals.reduce((a, g) => a + goalNeed(f, g, month), 0));
  // مصروف يومي فعلي (بدون الالتزامات) نتوقع استمراره لآخر الشهر
  const free = sum(f.tx, (x) => x.k === 'out' && !x.link && ym(x.date) === month), pace = d >= 7 ? (free / d) * (daysLeft - 1) : 0;
  const leftover = r2(t.inc + expectedIn - t.out - t.save - dueLeft), cashEnd = r2(cash + expectedIn - dueLeft);
  const perDay = Math.max(0, r2((Math.min(cashEnd, Math.max(leftover, 0) || cashEnd) - need) / daysLeft));
  const base = { expectedIn: r2(expectedIn), dueLeft, goalNeed: need, leftover, cashEnd, perDay, balance: cash };
  if (!f.tx.length && !f.sources.length && !f.bills.length && !f.debts.length && !f.circles.length && !f.goals.length && !f.holdings.length && !f.opening) return { ...base, state: 'empty', title: 'ابدأ بتسجيل دخلك والتزاماتك', notes: [] };

  const notes: string[] = [], late = open.filter((x) => x.late), lateDebt = f.debts.filter((x) => x.due < today && debtLeft(f, x) > 0);
  let state: State = 'good';
  const mark = (s: State, n: string) => { if (s === 'danger' || state === 'good') state = s; notes.push(n); };
  if (cashEnd < 0) mark('danger', `الموجود والدخل المتوقع أقل من الالتزامات بـ ${money(-cashEnd)}.`);
  if (lateDebt.length) mark('danger', `عدّى ميعاد سداد: ${lateDebt.map((x) => x.name).join('، ')}.`);
  if (late.length) mark('warn', `عندك ${late.length === 1 ? 'التزام متأخر' : late.length === 2 ? 'التزامين متأخرين' : `${late.length} التزامات متأخرة`} بقيمة ${money(r2(late.reduce((a, x) => a + x.amt, 0)))}.`);
  if (f.limit > 0 && t.out > f.limit) mark('warn', `صرفت أكتر من حد الشهر بـ ${money(r2(t.out - f.limit))}.`);
  if (cashEnd >= 0 && leftover < 0) mark('warn', `مصاريف الشهر أعلى من دخله بـ ${money(-leftover)}، والفرق من رصيدك السابق.`);
  if (cashEnd >= 0 && pace > 0 && cashEnd - pace < 0) mark('warn', `بنفس معدل الصرف الحالي فلوسك هتخلص قبل آخر الشهر.`);
  if (need > 0) {
    if (leftover - pace >= need) notes.push(`ماشي على هدفك: محتاج توفّر ${money(need)} الشهر ده وده متاح.`);
    else mark('warn', `هدفك محتاج ${money(need)} الشهر ده، والمتوقع يتبقى ${money(Math.max(0, r2(leftover - pace)))}.`);
  }
  const title = state === 'good' ? 'وضعك تمام' : state === 'warn' ? 'خد بالك' : 'وضعك في خطر';
  if (state === 'good' && !notes.length) notes.push('دخلك مغطي التزاماتك ومصاريفك.');
  return { ...base, state, title, notes };
}

export interface DebtPlan { left: number; perMonth: number; months: number; ok: boolean; suggest: number | null }
/** هل الدخل يكفي لسداد الدين في المدة؟ ولو لأ، المدة المناسبة بالشهور */
export function debtPlan(f: Fin, d: Debt, today: string): DebtPlan {
  const month = ym(today), left = debtLeft(f, d), months = Math.max(1, monthsBetween(month, ym(d.due)) + 1), perMonth = r2(left / months);
  const income = f.sources.filter((s) => !s.stopped).reduce((a, s) => a + estimate(f, s, month), 0);
  let fixed = f.bills.filter((b) => !b.stopped && b.every !== 'o').reduce((a, b) => a + (b.every === 'y' ? b.amt / 12 : b.amt), 0);
  for (const c of f.circles) if (monthsBetween(ym(c.start), month) < c.months) fixed += c.monthly;
  for (const x of f.debts) if (x.id !== d.id && debtLeft(f, x) > 0) fixed += debtInstallment(f, x, month);
  const past: number[] = [];
  for (let i = 1; i <= 3; i++) { const v = sum(f.tx, (t) => t.k === 'out' && !t.link && ym(t.date) === addMonths(month, -i)); if (v > 0) past.push(v); }
  const living = past.length ? past.reduce((a, b) => a + b, 0) / past.length : 0, room = income - fixed - living;
  const ok = left === 0 || room >= perMonth;
  return { left, perMonth, months, ok, suggest: ok ? null : room > 0 ? Math.ceil(left / room) : null };
}

/** أسعار الذهب المحفوظة: oz = دولار للأوقية، fx = سعر الدولار بالعملات، adj = فرق سعر الصاغة عن السعر العالمي */
export interface Gold { oz: number; fx: Record<string, number>; at: number; adj?: number; manual?: Record<string, number> }
const CODES: Record<string, string> = { 'ج.م': 'EGP', 'جنيه': 'EGP', 'EGP': 'EGP', 'ر.س': 'SAR', 'ريال': 'SAR', 'SAR': 'SAR', 'د.إ': 'AED', 'درهم': 'AED', 'AED': 'AED', 'د.ك': 'KWD', 'KWD': 'KWD', 'ر.ق': 'QAR', 'QAR': 'QAR', 'ر.ع': 'OMR', 'OMR': 'OMR', 'د.ب': 'BHD', 'BHD': 'BHD', 'د.أ': 'JOD', 'JOD': 'JOD', '$': 'USD', 'USD': 'USD', 'دولار': 'USD', '€': 'EUR', 'EUR': 'EUR', 'يورو': 'EUR' };
export const FX = [...new Set(Object.values(CODES))];
export const codeOf = (currency: string): string | null => CODES[currency.trim().replace(/\.$/, '')] ?? CODES[currency.trim().toUpperCase()] ?? null;
const OUNCE = 31.1034768;
/** سعر الجرام العالمي بدون تعديل، أو null لو مفيش سعر محفوظ أو العملة مش معروفة */
export function gramWorld(g: Gold | null, currency: string, karat: number): number | null {
  const c = codeOf(currency), rate = c && g ? (c === 'USD' ? 1 : g.fx[c]) : undefined;
  return g && g.oz > 0 && rate ? r2((g.oz / OUNCE) * rate * (karat / 24)) : null;
}
export function gramPrice(g: Gold | null, currency: string, karat: number): number | null {
  const w = gramWorld(g, currency, karat), m = g?.manual?.[currency];
  if (w !== null) return r2(w * (g!.adj ?? 1));
  return m ? r2((m * karat) / 21) : null;
}
/** المستخدم كتب سعر عيار 21 عند الصاغة: نحفظ نسبته للسعر العالمي عشان يفضل مظبوط مع كل تحديث */
export function withLocalPrice(g: Gold | null, currency: string, gram21: number | null): Gold {
  const base: Gold = g ?? { oz: 0, fx: {}, at: 0 }, w = gramWorld(base, currency, 21);
  if (!gram21) return { ...base, adj: undefined, manual: undefined };
  return { ...base, adj: w ? gram21 / w : undefined, manual: { [currency]: gram21 } };
}
export const holdingValue = (h: Holding, g: Gold | null, currency: string): number => {
  if (h.type === 'gold') { const p = gramPrice(g, currency, h.karat ?? 21); return p === null ? h.cost : r2(p * (h.grams ?? 0)); }
  return h.type === 'cash' ? h.cost : h.value ?? h.cost;
};
export function portfolio(f: Fin, g: Gold | null) {
  const cost = r2(f.holdings.reduce((a, h) => a + h.cost, 0)), value = r2(f.holdings.reduce((a, h) => a + holdingValue(h, g, f.currency), 0));
  return { cost, value, gain: r2(value - cost) };
}
/** بيع أو سحب: يرجّع المتبقي من الاستثمار، أو null لو خلص. تكلفة الجزء المتباع بتتشال بنسبته. */
export function sellPart(h: Holding, amount: number, grams?: number): Holding | null {
  if (h.type === 'cash') { const left = r2(h.cost - amount); return left > 0.009 ? { ...h, cost: left } : null; }
  if (h.type === 'gold' && h.grams && grams && grams < h.grams) { const left = r2(h.grams - grams); return { ...h, grams: left, cost: r2(h.cost * (left / h.grams)) }; }
  return null;
}
/** كل اللي معاك: الرصيد + التوفير للأهداف + الاستثمارات */
export const wealth = (f: Fin, g: Gold | null) => r2(balance(f) + sum(f.tx, (t) => t.link?.t === 'goal') + portfolio(f, g).value);

/* ---------- الزكاة ---------- */
/** karat: دار الإفتاء المصرية بتقدّر النصاب بـ 85 جرام عيار 21، وجمهور من العلماء على عيار 24 */
export interface Zakat { karat: 21 | 24; off: string[]; on: string[]; goods: number; owed: number; owe: number; minusDebts: boolean; start?: string; paid: { date: string; amt: number }[] }
export const NO_ZAKAT: Zakat = { karat: 21, off: [], on: [], goods: 0, owed: 0, owe: 0, minusDebts: true, paid: [] };
export const NISAB = 85;
export interface ZakatLine { id: string; name: string; amt: number; use: boolean }
export function zakat(f: Fin, g: Gold | null, z: Zakat) {
  const lines: ZakatLine[] = [];
  /** العقار مش بيدخل إلا لو المستخدم حدده (عروض تجارة) */
  const add = (id: string, name: string, amt: number, def = true) => { if (amt > 0) lines.push({ id, name, amt: r2(amt), use: def ? !z.off.includes(id) : z.on.includes(id) }); };
  add('cash', 'رصيدك الحالي', balance(f));
  add('goals', 'توفير الأهداف', sum(f.tx, (t) => t.link?.t === 'goal'));
  for (const h of f.holdings) add(h.id, h.name, holdingValue(h, g, f.currency), h.type !== 'estate');
  add('goods', 'بضاعة للتجارة', z.goods); add('owed', 'فلوس ليك عند الناس', z.owed);
  const assets = r2(lines.reduce((a, x) => a + (x.use ? x.amt : 0), 0)), debts = z.minusDebts ? r2(f.debts.reduce((a, d) => a + debtLeft(f, d), 0) + z.owe) : 0;
  const net = Math.max(0, r2(assets - debts)), gram = gramPrice(g, f.currency, z.karat), nisab = gram === null ? null : r2(gram * NISAB), reached = nisab !== null && net >= nisab;
  return { lines, assets, debts, net, nisab, reached, due: reached ? r2(net / 40) : 0 };
}
