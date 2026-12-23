/**
 * Winter on the site: 1 December to 6 January, every year, by the date in
 * London. Snow lies on the City and falls through it while you scroll.
 *
 * London keeps to UTC all winter, so the UTC date is London's date on every
 * day that matters here (test/season.test.js checks each hour of a year).
 *
 * The one rule, in one place. site/public/vt.js has to run before a page
 * first draws, when nothing can be imported, so it carries this function's
 * text as it stands: the same test fails if the two ever differ.
 */
export function isWinter(date) {
  const month = date.getUTCMonth();
  return month === 11 || (month === 0 && date.getUTCDate() <= 6);
}
