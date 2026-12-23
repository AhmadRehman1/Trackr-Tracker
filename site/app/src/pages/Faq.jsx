import Page from "../components/Page.jsx";

/** /faq: questions, answered. The Worker draws the firm pages inside this page's frame (site/src/firms.js). */
export default function Faq() {
  return (
    <Page
      title="Questions"
      description="Questions about Ahmad's Trackr: cost, where listings come from, privacy, and how it differs from The Trackr."
      path="/faq"
      closing
    >
      {/* On wide screens the heading stays in view on the left, the questions on the right. */}
      <div className="faq-layout">
      <section className="page-head" aria-labelledby="page-title">
        <p className="kicker">Questions</p>
        <h1 id="page-title">Questions, answered.</h1>
        <p className="lede">Something not covered here? Email <a href="mailto:info@ahmadstrackr.me">info@ahmadstrackr.me</a> or <a href="/#feedback">send feedback</a>, and we’ll reply.</p>
      </section>
      <section className="faq" aria-label="Questions">
        <details>
          <summary>Is it free?</summary>
          <p>Yes. There are no adverts, no paid version and no card details. It runs on free hosting.</p>
        </details>
        <details>
          <summary>Who is it for?</summary>
          <p>Any UK university student. First years (and second years on a four-year course) get spring weeks, insight days and events, and the internships that take first years: every internship and placement says whether first years can apply, and why, and so does a spring week or insight day that isn’t for them. Second and penultimate years get summer and off-cycle internships and placement years as well. Each listing says what it is, and you can filter the list and your emails to the types you want. The firm’s own page always has the final word on who can apply.</p>
        </details>
        <details>
          <summary>How is this different from The Trackr?</summary>
          <p>It brings together spring weeks, insight days, internships, placements and events from several job sites (The Trackr, TargetJobs, Higherin and eFinancialCareers) and over 200 firms’ own careers sites: hundreds of firms in all, including smaller ones the big trackers miss. Links go to the firm’s own page wherever we can find it. You also get your own application tracker, a morning email and your dates in your calendar.</p>
        </details>
        <details>
          <summary>Where do the listings come from, and how fresh are they?</summary>
          <p>They’re checked every morning before 6am, and three more times each weekday, so a programme that opens at 9am is usually here by lunchtime. Listings that close or disappear are removed, and links go to the programme’s own page where we can find it, and to the firm’s careers page until applications open.</p>
        </details>
        <details>
          <summary>Is this The Trackr?</summary>
          <p>No. It’s an independent student project and isn’t affiliated with The Trackr or any employer. It includes listings from The Trackr alongside other sites, and every link goes to the original source.</p>
        </details>
        <details>
          <summary>Do I need a password?</summary>
          <p>No. Your tracker lives at a private link we email you. Open it on your phone and laptop, or add it to your home screen. Lost it? <a href="/signin">Enter your email</a> and we’ll send it again.</p>
        </details>
        <details>
          <summary>Can I put my deadlines in my calendar?</summary>
          <p>Yes. In Settings on your tracker, choose Apple Calendar or Google Calendar, or copy the link into Outlook. Your test and interview dates appear with a reminder the evening before, and you can add closing dates too.</p>
        </details>
        <details>
          <summary>Can you tell me when something specific comes up?</summary>
          <p>Yes. Search the list or pick filters, then choose Save this search. When something new matches, it’s at the top of your next email. You can keep up to five. To hear when one programme opens, choose Tell me when it opens on it. If it’s already open, choose Remind me before it closes. If it has no closing date yet, choose Remind me if it gets a closing date.</p>
        </details>
        <details>
          <summary>How do you know how long a firm takes to reply?</summary>
          <p>From students who chose to share when their own applications moved on. A firm’s page shows it once at least five people have, as one figure, and never says who. Sharing is off unless you turn it on in Settings, and turning it off deletes your dates.</p>
        </details>
        <details>
          <summary>What do you keep about me?</summary>
          <p>Your email, your first name if you give it, your university and year if you choose them, what you’ve marked, your notes and any searches you save. Nothing is sold or shared for marketing. Every email has a link to stop them, and you can delete your tracker in Settings. The <a href="/privacy">privacy policy</a> has the details.</p>
        </details>
        <details>
          <summary>Who made this?</summary>
          <p>Ahmad, a student, built it for friends and coursemates going through spring week season. Ideas and bug reports are welcome: <a href="/#feedback">send feedback</a>.</p>
        </details>
      </section>
      </div>
    </Page>
  );
}
