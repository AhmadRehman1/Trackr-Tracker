// The Share buttons on the firm pages: the phone's own share sheet where
// there is one (WhatsApp, Messages...), otherwise the link is copied. The
// buttons stay hidden without JavaScript, since they'd do nothing.
for (const button of document.querySelectorAll("[data-share]")) {
  button.hidden = false;
  const label = button.firstChild;
  button.addEventListener("click", async () => {
    const url = new URL(button.dataset.share, location.origin).toString();
    const title = button.dataset.shareTitle;
    const when = button.dataset.shareWhen;
    const text = `${title}${when ? ` (${when.toLowerCase()})` : ""}. Found on Ahmad’s Trackr:`;
    try {
      if (navigator.share) return await navigator.share({ title, text, url });
      await navigator.clipboard.writeText(`${text} ${url}`);
      label.textContent = "Link copied";
      setTimeout(() => (label.textContent = "Share"), 2000);
    } catch {
      // Closed the share sheet, or copying isn't allowed: nothing to do.
    }
  });
}
