// The short link /r/<code> (see shortLinkPage in site/src/worker.js): by now
// /carry.js has run, so save the code and go on to the front page. If the
// device wouldn't keep it (private browsing, storage blocked), the code goes
// along in the address instead, as on any other link.
{
  const code = document.currentScript?.dataset.code ?? "";
  // The page this link is for: the front page unless trackr_ref_codes.json says another of ours.
  const to = document.currentScript?.dataset.to ?? "/";
  let saved = false;
  try {
    saved = globalThis.trackrCapture?.(code) === true;
  } catch {
    // storage blocked
  }
  location.replace(saved ? to : `${to}${to.includes("?") ? "&" : "?"}ref=${encodeURIComponent(code)}`);
}
