/** يولّد جدول المناطق الزمنية (من tzdata) وتواريخ رمضان (تقويم أم القرى). التشغيل على Linux: node scripts/make-data.mjs */
import fs from 'node:fs';
const Z = '/usr/share/zoneinfo/', names = new Intl.DisplayNames('ar', { type: 'region' }), zones = {}, countries = {};
for (const l of fs.readFileSync(Z + 'zone.tab', 'utf8').split('\n')) {
  if (!l || l[0] === '#') continue;
  const [cc, c, tz] = l.split('\t'), m = c.match(/^([+-]\d+)([+-]\d+)$/);
  const lat = (() => { const d = m[1].slice(1); return (m[1][0] === '-' ? -1 : 1) * (+d.slice(0, 2) + +d.slice(2, 4) / 60 + (+d.slice(4) || 0) / 3600); })();
  const lng = (() => { const d = m[2].slice(1); return (m[2][0] === '-' ? -1 : 1) * (+d.slice(0, 3) + +d.slice(3, 5) / 60 + (+d.slice(5) || 0) / 3600); })();
  zones[tz] = [+lat.toFixed(3), +lng.toFixed(3), cc]; countries[cc] = names.of(cc);
}
for (const l of fs.readFileSync(Z + 'tzdata.zi', 'utf8').split('\n')) { const [k, to, from] = l.split(' '); if (k === 'L' && zones[to] && !zones[from] && from.includes('/') && !from.startsWith('Etc/')) zones[from] = zones[to]; }
const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', month: 'numeric' }), ramadan = [];
let start = null;
for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2077, 0, 1); t += 864e5) {
  const d = new Date(t).toISOString().slice(0, 10), r = f.formatToParts(t).find((p) => p.type === 'month').value === '9';
  if (r && !start) start = d; if (!r && start) { ramadan.push([start, d]); start = null; }
}
fs.writeFileSync('src/data/geo.json', JSON.stringify({ zones, countries, ramadan }));
console.log(Object.keys(zones).length, zones['Africa/Cairo'], zones['Asia/Riyadh'], zones['Asia/Calcutta'], zones['America/New_York'], ramadan.slice(0, 3));
