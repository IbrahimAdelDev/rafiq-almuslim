/** [الاسم، خط العرض، خط الطول، أسماء محتملة من خدمة النظام] */
const G: [string, number, number, RegExp][] = [
  ['القاهرة', 30.06, 31.27, /cairo|القاهر/i], ['الجيزة', 29.99, 31.17, /giza|jiza|الجيز/i], ['الإسكندرية', 31.2, 29.92, /alex|سكندري/i],
  ['القليوبية', 30.41, 31.18, /qal[iy]o?u?b|qalyub|القليوب/i], ['الشرقية', 30.59, 31.5, /sharqia|sharkia|ash sharq|الشرقي/i], ['الدقهلية', 31.04, 31.38, /daqah|dakah|الدقهل/i],
  ['الغربية', 30.79, 31.0, /gharb|الغربي/i], ['المنوفية', 30.55, 31.01, /m[eo]n[uo]f|minuf|المنوفي/i], ['البحيرة', 31.04, 30.47, /beh[ei]|buhay|البحير/i],
  ['كفر الشيخ', 31.11, 30.94, /kafr|كفر الشيخ/i], ['دمياط', 31.42, 31.81, /dami|dumy|دمياط/i], ['بورسعيد', 31.26, 32.28, /port said|bur sa|بورسعيد|بور سعيد/i],
  ['الإسماعيلية', 30.6, 32.27, /ismai|سماعيلي/i], ['السويس', 29.97, 32.53, /suez|as suways|السويس/i], ['الفيوم', 29.31, 30.84, /fa[iy]+[uo]m|الفيوم/i],
  ['بني سويف', 29.07, 31.1, /beni suef|bani s|بني سويف/i], ['المنيا', 28.1, 30.75, /min[iy]a|المنيا/i], ['أسيوط', 27.18, 31.18, /as[iy]+[uo]t|سيوط/i],
  ['سوهاج', 26.56, 31.69, /sohag|suhaj|سوهاج/i], ['قنا', 26.16, 32.72, /qena|qina|قنا/i], ['الأقصر', 25.69, 32.64, /luxor|uqsur|قصر/i], ['أسوان', 24.09, 32.9, /aswan|سوان/i],
  ['البحر الأحمر', 27.26, 33.81, /red sea|bahr al ahmar|البحر الأحمر/i], ['مطروح', 31.35, 27.24, /matr[uo]+h|مطروح/i], ['الوادي الجديد', 25.45, 30.55, /new valley|wadi al jadid|الوادي الجديد/i],
  ['شمال سيناء', 31.13, 33.8, /north sinai|shamal sina|شمال سيناء/i], ['جنوب سيناء', 28.24, 33.62, /south sinai|janub sina|جنوب سيناء/i],
];
/** اسم المحافظة من خدمة النظام، ولو مش متاحة (بدون نت) أقرب عاصمة محافظة */
export function governorate(lat: number, lng: number, region?: string | null): string {
  if (region) { const g = G.find((x) => x[3].test(region)); if (g) return g[0]; }
  let best = G[0], d = Infinity;
  for (const g of G) { const x = (g[1] - lat) ** 2 + ((g[2] - lng) * Math.cos((lat * Math.PI) / 180)) ** 2; if (x < d) { d = x; best = g; } }
  return best[0];
}
