// Starts the drill on a /practice/<slug> page: the page's
// <div id="drill" data-drill="slug"> names the spec in ./drills/.
import { runDrill } from "./engine.js";

const root = document.getElementById("drill");
if (root?.dataset.drill) {
  import(`./drills/${root.dataset.drill}.js`)
    .then((m) => runDrill(root, m.default))
    .catch((err) => {
      console.error(err);
      root.textContent = "This drill didn’t load. Reload the page to try again.";
    });
}
