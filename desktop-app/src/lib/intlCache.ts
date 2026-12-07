// Formateurs Intl GARDÉS (créer un Intl.DateTimeFormat / NumberFormat coûte cher : ~0,1 ms chacun). Les pages
// iRemoTech en refaisaient un à chaque nombre ou heure affiché, des milliers de fois par affichage (audit du 07/12/2026).
const dates = new Map<string, Intl.DateTimeFormat>()
const nums = new Map<string, Intl.NumberFormat>()
export function dtf(locale: string, opts: Intl.DateTimeFormatOptions = {}): Intl.DateTimeFormat {
  const k = locale + JSON.stringify(opts)
  let f = dates.get(k)
  if (!f) { f = new Intl.DateTimeFormat(locale, opts); dates.set(k, f) }
  return f
}
export function nf(locale: string, opts: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const k = locale + JSON.stringify(opts)
  let f = nums.get(k)
  if (!f) { f = new Intl.NumberFormat(locale, opts); nums.set(k, f) }
  return f
}
