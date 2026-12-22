import Page from "../components/Page.jsx";

// /practice/weak-spots: a short paper made on the device from the kinds of
// question someone has been getting wrong (site/public/practice/weak-spots.js).

export default function WeakSpots() {
  return (
    <Page title="Your weak spots" description="A short practice paper made from the kinds of question you get wrong most, across every online test drill." path="/practice/weak-spots" modules={["/practice/weak-spots.js"]} bodyClass="drill-page">
      <div className="page-top drill-top night">
        <section className="page-head drill-head" aria-labelledby="page-title">
          <p className="kicker">
            <a href="/practice">Online test practice</a>
          </p>
          <h1 id="page-title">Your weak spots</h1>
          <p className="lede">A short paper made from the kinds of question you’ve been getting wrong, and nothing you’re already good at.</p>
        </section>
      </div>
      <div id="weak-drill" className="drill">
        <p className="drill-loading">This needs JavaScript to run. If it doesn’t appear, reload the page.</p>
      </div>
      <div className="drill-info">
        <section aria-labelledby="how-title">
          <h2 id="how-title">How it’s made</h2>
          <p>Every drill notes which kinds of question you got right. This takes your last dozen answers to each kind, picks the weakest five and makes new questions of each. Get a kind right four times in five and it drops out.</p>
        </section>
        <section aria-labelledby="where-title">
          <h2 id="where-title">Where it’s kept</h2>
          <p>On this device only. Your scores are never sent to us, so another phone or laptop starts afresh.</p>
        </section>
      </div>
    </Page>
  );
}
