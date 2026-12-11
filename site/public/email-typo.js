// "Did you mean …@gmail.com?" for the sign-up forms (/signup.js and the
// front page's JoinForm), which load this when an address is sent. People
// signed up as …@gmail.con and …@icloud.coml and never got their link: an
// address like that passes every check but can't receive mail. Only common
// slips are corrected: a mistyped ending (.con, .co.ul) on any address, and a
// misspelt big provider (gmial, hotmial). Anything else is left alone, and the
// form still sends what was typed if it's sent again.

// Endings that are never real, and the one that was meant.
const ENDINGS = {
  con: "com", cmo: "com", coml: "com", comm: "com", ocm: "com", vom: "com", xom: "com", cpm: "com", c0m: "com", colm: "com", ckm: "com", cim: "com", comn: "com",
  "co.ul": "co.uk", "co.uj": "co.uk", "co.yk": "co.uk", "co.ik": "co.uk", "co.jk": "co.uk", couk: "co.uk", "co.k": "co.uk", "co.u": "co.uk",
  "ac.ul": "ac.uk", "ac.uj": "ac.uk", "ac.yk": "ac.uk", "ac.ik": "ac.uk", acuk: "ac.uk", "ac.k": "ac.uk", "ac.u": "ac.uk",
};

// The big providers' names. A known name with another real ending (hotmail.fr) is left alone.
const PROVIDERS = ["gmail", "googlemail", "hotmail", "outlook", "icloud", "yahoo", "btinternet", "protonmail", "virginmedia"];
// Real providers a letter away from one of those, which must never be "corrected".
const REAL = new Set(["mail", "gmx", "ymail", "live", "me", "msn", "aol", "sky", "proton", "email"]);
// Endings that are real but are a slip on a big provider's name (gmail.co, gmail.cm).
const PROVIDER_ENDINGS = { co: "com", cm: "com", om: "com", "com.uk": "co.uk" };

/** Edit distance between two short strings, counting a swap of two letters next to each other as one. */
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** The big provider `name` was probably meant to be, or null. */
function provider(name) {
  if (PROVIDERS.includes(name) || REAL.has(name)) return null;
  let best = null;
  let bestDistance = Infinity;
  for (const p of PROVIDERS) {
    const away = distance(name, p);
    // One slip in a short name, two in a longer one.
    if (away <= (p.length <= 5 ? 1 : 2) && away < bestDistance) {
      best = p;
      bestDistance = away;
    }
  }
  return best;
}

/** The address that was probably meant ("name@gmail.com" for "name@gmial.con"), or null if it looks fine. */
export function suggestEmail(email) {
  const at = String(email ?? "").trim().lastIndexOf("@");
  if (at < 1) return null;
  const typed = String(email).trim();
  const local = typed.slice(0, at);
  const domain = typed.slice(at + 1).toLowerCase().replace(/\.+$/, "");
  const dot = domain.indexOf(".");
  if (dot < 1) return null;
  let name = domain.slice(0, dot);
  let ending = domain.slice(dot + 1);
  // Fix the ending: the whole of it (co.ul), or its last part (uni.ac.ul -> its ac.ul).
  for (const bad of Object.keys(ENDINGS)) {
    if (ending === bad) ending = ENDINGS[bad];
    else if (ending.endsWith(`.${bad}`)) ending = `${ending.slice(0, -bad.length)}${ENDINGS[bad]}`;
  }
  const meant = provider(name);
  if (meant) name = meant;
  if (PROVIDERS.includes(name) && PROVIDER_ENDINGS[ending]) ending = PROVIDER_ENDINGS[ending];
  const fixed = `${name}.${ending}`;
  return fixed === domain ? null : `${local}@${fixed}`;
}
