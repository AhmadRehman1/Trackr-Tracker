// The browser's offer to install the app comes once, soon after the page
// starts, so it's caught here (main.jsx) and kept for the button in Settings,
// which is fetched later.
export const install = { offer: null };

addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  install.offer = e;
});
