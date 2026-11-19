// A firm's page address, shared by the app (links and share links) and the
// Worker (which serves /firms/<slug>): "J.P. Morgan" -> "jp-morgan",
// "Crédit Agricole" -> "credit-agricole", "M&G" -> "m-and-g". The Worker
// sends other spellings of a firm's name on to its one page.

export function slugOf(name) {
  return String(name ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[.'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The firm's page, or a share link to one of its listings (`key`). */
export function firmPath(company, key) {
  const slug = slugOf(company);
  if (!slug) return null;
  return key ? `/firms/${slug}?l=${encodeURIComponent(key)}` : `/firms/${slug}`;
}
