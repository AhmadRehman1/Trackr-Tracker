import Page from "../components/Page.jsx";

/** /accessibility: the accessibility statement. */
export default function Accessibility() {
  return (
    <Page
      title="Accessibility"
      description="How accessible Ahmad's Trackr is, the standard it aims for, how it's tested, and how to tell us about anything that's hard to use."
      path="/accessibility"
      doc
    >
      <h1>Accessibility statement</h1>
      <p className="updated">Last updated 1 November 2026.</p>
      <div className="doc-summary">
        <h2 id="summary">The short version</h2>
        <ul>
          <li>We want everyone to be able to use Ahmad’s Trackr, including people who use a screen reader, a keyboard, zoom or other assistive technology.</li>
          <li>We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA.</li>
          <li>If something is hard to use, email <a href="mailto:info@ahmadstrackr.me">info@ahmadstrackr.me</a> and we’ll fix it or get you the information another way.</li>
        </ul>
      </div>
      <h2 id="scope">1. What this covers</h2>
      <p>1.1 This statement covers the website at ahmadstrackr.me, including the opportunities list, your tracker and its settings, and the emails we send.</p>
      <p>1.2 Links go to employers’ and job sites’ own pages. We don’t control how accessible those are.</p>
      <h2 id="what-you-can-do">2. What you should be able to do</h2>
      <ul>
        <li>Use every part of the site with a keyboard alone, with a visible focus outline and a “Skip to content” link on every page.</li>
        <li>Use it with a screen reader. Pages use proper headings, labelled buttons and form fields, and announce changes such as “Saved”.</li>
        <li>Zoom text up to 200% without losing content, and use the site on a narrow phone screen without scrolling sideways.</li>
        <li>Use light or dark mode, following your device’s setting, with text contrast that meets WCAG AA in both.</li>
        <li>Turn off animation by switching on “Reduce motion” on your device.</li>
        <li>Read the morning emails as plain text if your mail app prefers it.</li>
      </ul>
      <h2 id="testing">3. How we test it</h2>
      <p>3.1 Each change to the site is checked automatically before it goes live. The checks run the axe accessibility tester against WCAG 2.2 A and AA on every page, in light and dark mode, at phone and desktop sizes, with menus and panels open. They also test that the main tasks work with a keyboard.</p>
      <p>3.2 Automated tools catch many problems but not all of them. The site hasn’t yet had an independent audit or been tested by a panel of disabled users.</p>
      <h2 id="known-issues">4. Known problems</h2>
      <p>4.1 We aren’t aware of any parts of the site that fail WCAG 2.2 AA. If you find one, please tell us and we’ll list it here until it’s fixed.</p>
      <p>4.2 The listings come from other websites, so some programme names and descriptions are written by employers rather than by us, and may not be in plain English.</p>
      <h2 id="contact">5. Tell us about a problem</h2>
      <p>5.1 If you can’t use something, or need information in another format, email <a href="mailto:info@ahmadstrackr.me">info@ahmadstrackr.me</a> or <a href="/#feedback">send feedback</a>. Say which page and what you were trying to do, and what device, browser or assistive technology you use if you can.</p>
      <p>5.2 We aim to reply within 5 working days. This is a one-person student project, so please bear with us, but accessibility problems go to the top of the list.</p>
    </Page>
  );
}
