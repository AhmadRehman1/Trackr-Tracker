// The static pages, written in JSX and rendered to plain HTML in
// site/public by `npm run pages` (prerender.mjs). The front page, the live
// list and the tracker aren't here: they're the app (index.html, main.jsx).
import Accessibility from "./Accessibility.jsx";
import Faq from "./Faq.jsx";
import HowItWorks from "./HowItWorks.jsx";
import NotFound from "./NotFound.jsx";
import Practice from "./Practice.jsx";
import { DRILL_PAGES } from "./Drill.jsx";
import WeakSpots from "./WeakSpots.jsx";
import Privacy from "./Privacy.jsx";
import Signup, { SigninPage } from "./Signup.jsx";
import Terms from "./Terms.jsx";
import TestPrep from "./TestPrep.jsx";
import WhatsNew from "./WhatsNew.jsx";

/** Each page's file in site/public, and its component (drill pages are in practice/). */
export const PAGES = {
  "404.html": NotFound,
  "accessibility.html": Accessibility,
  "faq.html": Faq,
  "how-it-works.html": HowItWorks,
  "practice.html": Practice,
  ...DRILL_PAGES,
  "practice/weak-spots.html": WeakSpots,
  "privacy.html": Privacy,
  "signin.html": SigninPage,
  "signup.html": Signup,
  "terms.html": Terms,
  "test-prep.html": TestPrep,
  "whats-new.html": WhatsNew,
};
