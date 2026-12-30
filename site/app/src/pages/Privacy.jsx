import Page from "../components/Page.jsx";

/** /privacy: the privacy policy. */
export default function Privacy() {
  return (
    <Page
      title="Privacy policy"
      description="What Ahmad's Trackr keeps about you, why, who it's shared with, how long it's kept, and how to delete your tracker."
      path="/privacy"
      doc
      modules={["/toc.js"]}
    >
      <div className="doc-cols">
      <div className="doc-intro">
      <h1>Privacy policy</h1>
      <p className="updated">Last updated 30 December 2026. This version takes effect on that date.</p>
      <div className="doc-summary">
        <h2 id="summary">The short version</h2>
        <ul>
          <li>We keep your email address, your first name if you give it, your university and the year you’re in if you choose them, your settings, and what you mark and write in your tracker. That’s what the tracker needs to work.</li>
          <li>We use it only to run your tracker, send the emails you’ve asked for, keep the site safe and improve it. We never sell it, never use it for advertising, and never send marketing.</li>
          <li>If you use Find programmes for you, an AI model run by Cloudflare, which hosts the site, reads what you write there to search the list. We don’t keep it, and it isn’t sent to anyone else.</li>
          <li>There are no cookies and no advertising or cross-site tracking.</li>
          <li>You can stop the emails at any time, and delete everything yourself in Settings, under Delete my tracker.</li>
          <li>You have rights under UK data protection law. Email <a href="mailto:info@ahmadstrackr.me">info@ahmadstrackr.me</a> to use them.</li>
        </ul>
        <p>The rest of this policy gives the full detail. If anything in the short version differs from the detail below, the detail applies.</p>
      </div>
      </div>
      <nav className="doc-contents" aria-label="Contents">
        <h2>Contents</h2>
        <ol>
          <li><a href="#about">About this policy</a></li>
          <li><a href="#controller">Who is responsible for your data</a></li>
          <li><a href="#collect">What we collect and where it comes from</a></li>
          <li><a href="#use">How we use it, and our lawful bases</a></li>
          <li><a href="#sensitive">Sensitive information</a></li>
          <li><a href="#device">Storage on your device, and cookies</a></li>
          <li><a href="#emails">Emails we send</a></li>
          <li><a href="#sharing">Who we share it with</a></li>
          <li><a href="#transfers">Transfers outside the UK</a></li>
          <li><a href="#retention">How long we keep it</a></li>
          <li><a href="#security">How we protect it</a></li>
          <li><a href="#rights">Your rights</a></li>
          <li><a href="#automated">Automated decisions</a></li>
          <li><a href="#age">Age</a></li>
          <li><a href="#links">Other websites</a></li>
          <li><a href="#changes">Changes to this policy</a></li>
          <li><a href="#complaints">Questions and complaints</a></li>
        </ol>
      </nav>
      <div className="doc-sections">
      <h2 id="about">1. About this policy</h2>
      <p>1.1 This policy explains how personal data is collected and used when you visit ahmadstrackr.me (the <strong>site</strong>), sign up for a tracker, receive our emails or contact us. Together, these are the <strong>service</strong>.</p>
      <p>1.2 It is written to meet the requirements of the UK General Data Protection Regulation (<strong>UK GDPR</strong>), the Data Protection Act 2018 and the Privacy and Electronic Communications Regulations 2003 (<strong>PECR</strong>).</p>
      <p>1.3 In this policy, <strong>we</strong>, <strong>us</strong> and <strong>our</strong> mean Ahmad Rehman, who runs the service. <strong>You</strong> means anyone who uses the service. <strong>Personal data</strong> means any information about you from which you can be identified.</p>
      <p>1.4 Please also read our <a href="/terms">terms of use</a>, which govern your use of the service.</p>
      <h2 id="controller">2. Who is responsible for your data</h2>
      <p>2.1 Ahmad Rehman is the controller of your personal data. The controller is the person who decides why and how it is used, and who is responsible for it under data protection law. Ahmad is a student and runs the service as a free personal project, not as a business.</p>
      <p>2.2 You can contact us about anything in this policy, or to use any of your rights, by:</p>
      <ul>
        <li>emailing <a href="mailto:info@ahmadstrackr.me">info@ahmadstrackr.me</a>;</li>
        <li>replying to any email we send you; or</li>
        <li>using the feedback box on the site.</li>
      </ul>
      <p>2.3 We have not appointed a data protection officer, because the law does not require one for a service of this kind. Ahmad deals with all data protection matters personally.</p>
      <h2 id="collect">3. What we collect and where it comes from</h2>
      <p>3.1 <strong>Information you give us.</strong></p>
      <div className="table-scroll" role="region" aria-label="What you give us" tabIndex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Information</th>
              <th scope="col">When</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Your email address</td>
              <td>When you sign up or sign in, and if you add one to a feedback message so we can reply.</td>
            </tr>
            <tr>
              <td>Your first name</td>
              <td>If you choose to give it when you set up your tracker, or in Settings. It is optional.</td>
            </tr>
            <tr>
              <td>The year you’re in</td>
              <td>If you choose it when you set up your tracker, or in Settings (for example first year or master’s). It is optional and is used to suggest which kinds of opportunity to email you about, and to leave out programmes that aren’t for your year.</td>
            </tr>
            <tr>
              <td>Your university</td>
              <td>If you choose one in Settings. It is optional and is used to show you campus events at your university.</td>
            </tr>
            <tr>
              <td>Your tracker</td>
              <td>The status you set for each listing (for example applied, online test, interview, offer, rejected or not interested), the dates of your next steps, any notes you write, and the programmes you follow, so we can email you when they open and before they close.</td>
            </tr>
            <tr>
              <td>Saved searches</td>
              <td>If you choose Save this search: the words and filters in it, up to five searches.</td>
            </tr>
            <tr>
              <td>Dates your applications moved on</td>
              <td>Only if you turn on sharing how long firms take to reply. From then on, the date you mark each application as applied, online test, interview, offer or rejected. It is off unless you turn it on.</td>
            </tr>
            <tr>
              <td>Your email settings</td>
              <td>Whether you want emails daily, weekly, only about programmes you follow, or not at all, and which kinds of opportunity they should cover.</td>
            </tr>
            <tr>
              <td>Feedback</td>
              <td>Anything you write in the feedback box, and anything you write when you email us.</td>
            </tr>
            <tr>
              <td>Requests for suggestions</td>
              <td>What you write in Find programmes for you, each time you use it. An AI model run by Cloudflare reads it to search the list (see <a href="#sharing">section 8</a>). We don’t store it.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>3.2 <strong>Information created when you use the service.</strong></p>
      <ul>
        <li><strong>Private links.</strong> When you sign up, we create a long random link that opens your tracker. If you ask for one, we also create a separate private calendar link. These links identify your tracker, so they are personal data.</li>
        <li><strong>Account records.</strong> When your tracker was created and when you first opened your link. This confirms the email address belongs to you before we send you any regular emails. If you turn the emails off, we also note when and how (for example in Settings, or with your mail app’s Unsubscribe button). We note the days we send you some emails, and when we told you a programme you follow had opened, so you don’t get the same news twice.</li>
        <li><strong>Where you came from.</strong> When you sign up on the site, we note the website that sent you (for example Google, if it says), any label on the link you followed (such as a society’s, or the code on a friend’s invite link, so we can count how many people each friend has introduced), and which of our pages you signed up from. So that this still counts if you sign up a few days after your first visit, the label and the website that sent you are kept on your device for up to 30 days (see <a href="#device">section 6</a>). If you follow more than one labelled link, the first one counts. We also count visits from labelled links, whether or not you sign up: the first time a device arrives with a label, we record the label, the page it landed on and the time, and nothing about you or your device, so we can see which of our posts people find useful.</li>
        <li><strong>Sign-up requests.</strong> Each time someone asks for a sign-in link, we record the email address, the time, whether the email was sent, and the IP address the request came from.</li>
        <li><strong>Feedback records.</strong> The time a message was sent, the IP address it came from, and, if you were signed in, which tracker it came from.</li>
        <li><strong>Suggestion records.</strong> Each time the AI model answers a question for you in Find programmes for you, the time, the IP address it came from, if you were signed in which tracker it came from, and how much of our free daily AI allowance it used. Not what you wrote. These are kept only to share that allowance out fairly.</li>
      </ul>
      <p>3.3 <strong>Information collected automatically by our hosting provider.</strong> Cloudflare, which hosts the site, necessarily processes the IP address and browser information of every visitor to deliver pages and protect the site from attacks. Cloudflare Web Analytics gives us totals, such as how many visits each page had, which sites referred visitors and which browsers and countries they came from. It does not use cookies or identify individual visitors to us.</p>
      <p>3.4 <strong>Information we do not collect.</strong> We do not ask for or collect passwords, your date of birth, your address, your phone number, payment details, your CV, or any information from social networks. We do not buy data about you from anyone.</p>
      <p>3.5 <strong>Listings.</strong> The opportunities on the site are gathered from public careers and job websites. They describe employers’ programmes, not people, and are not personal data about you.</p>
      <h2 id="use">4. How we use it, and our lawful bases</h2>
      <p>4.1 Data protection law only allows us to use your personal data where we have a lawful basis. The table below sets out each purpose and the basis we rely on.</p>
      <div className="table-scroll" role="region" aria-label="How we use it" tabIndex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Purpose</th>
              <th scope="col">Data used</th>
              <th scope="col">Lawful basis</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Creating your tracker and sending your sign-in link</td>
              <td>Email address, name, private link</td>
              <td>Contract: it is needed to provide the service you asked for (UK GDPR Article 6(1)(b)).</td>
            </tr>
            <tr>
              <td>Showing, saving and syncing your tracker</td>
              <td>Tracker contents, university, settings, private link</td>
              <td>Contract (Article 6(1)(b)).</td>
            </tr>
            <tr>
              <td>Sending the daily or weekly emails you choose, with new listings, closing dates and your next steps</td>
              <td>Email address, name, settings, university, tracker contents</td>
              <td>Contract (Article 6(1)(b)).</td>
            </tr>
            <tr>
              <td>Showing your saved searches, and telling you in your regular emails when something new matches one</td>
              <td>Saved searches, university</td>
              <td>Contract (Article 6(1)(b)): it is a feature you ask for each time you save one.</td>
            </tr>
            <tr>
              <td>Working out how long each firm usually takes to reply, and showing it on the site</td>
              <td>The dates your applications moved on, if you share them. What is shown is one figure for a firm (the middle one of everyone’s), only when at least five people have shared one, and never who they are.</td>
              <td>Consent (Article 6(1)(a)). You can withdraw it at any time in Settings, which deletes your dates.</td>
            </tr>
            <tr>
              <td>Providing your private calendar feed</td>
              <td>Calendar link, the listings you track and their dates</td>
              <td>Contract (Article 6(1)(b)).</td>
            </tr>
            <tr>
              <td>Suggesting listings that fit what you describe in Find programmes for you</td>
              <td>What you write, and your university if you chose one. Which listings you’ve already marked is used only on your own device, to leave them out, and isn’t sent.</td>
              <td>Contract (Article 6(1)(b)): it is a feature you ask for each time you use it.</td>
            </tr>
            <tr>
              <td>Preventing abuse, such as automated sign-ups, spam and attacks, and keeping the service secure</td>
              <td>IP addresses, sign-up requests, feedback records, suggestion records</td>
              <td>Legitimate interests (Article 6(1)(f)): keeping the service safe and available for everyone.</td>
            </tr>
            <tr>
              <td>Reading and replying to feedback and questions</td>
              <td>Your message, and your email address if you give one</td>
              <td>Legitimate interests (Article 6(1)(f)): responding to you and fixing problems.</td>
            </tr>
            <tr>
              <td>Understanding how the service is used, so it can be improved</td>
              <td>Totals only, such as how many people have signed up, where sign-ups came from, how emails were turned off and which listings are tracked most. These are counted without showing who is who.</td>
              <td>Legitimate interests (Article 6(1)(f)): improving the service.</td>
            </tr>
            <tr>
              <td>Telling you about important changes to the service, this policy or the terms</td>
              <td>Email address</td>
              <td>Legitimate interests (Article 6(1)(f)): keeping you informed about a service you use.</td>
            </tr>
            <tr>
              <td>Complying with the law, and establishing or defending legal claims</td>
              <td>Any relevant data</td>
              <td>Legal obligation (Article 6(1)(c)) and legitimate interests (Article 6(1)(f)).</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>4.2 Where we rely on legitimate interests, we have considered your interests and rights and concluded that they do not override ours. The use involved is limited, expected, and has little or no impact on you. You have the right to object to it, as explained in <a href="#rights">section 12</a>.</p>
      <p>4.3 If you do not give us your email address, we cannot create a tracker for you. You can still browse the listings, and try the tracker on your own device without signing up (see <a href="#device">section 6</a>).</p>
      <p>4.4 We will only use your personal data for the purposes above, or for a purpose compatible with them. If we need to use it for a new, unrelated purpose, we will tell you first and explain the lawful basis.</p>
      <h2 id="sensitive">5. Sensitive information</h2>
      <p>5.1 We do not ask for special category data. This is information about racial or ethnic origin, religious or philosophical beliefs, health, sexual orientation, political opinions, trade union membership, or genetic or biometric data.</p>
      <p>5.2 Some programmes on the site are for particular groups of students, such as women or under-represented groups. If you track an application to one of them, this could suggest something about you. We store it only because you chose to track it, use it only to run your tracker and emails, and never analyse it, draw conclusions from it or share it. If you share how long firms take to reply, these programmes are always left out. You can remove it from your tracker, or delete your tracker, at any time.</p>
      <p>5.3 Please do not write special category data, or anyone else’s personal data, in your notes, your feedback or what you ask Find programmes for you.</p>
      <h2 id="device">6. Storage on your device, and cookies</h2>
      <p>6.1 The site does not use cookies, and runs no advertising, social media or cross-site tracking code.</p>
      <p>6.2 The site does save some information in your browser’s local storage on your own device, so that it works as you’d expect. Under PECR this is allowed without asking for consent, because each item is strictly necessary for a service you have asked for. None of it is used for tracking.</p>
      <div className="table-scroll" role="region" aria-label="What’s kept on your device" tabIndex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">What it’s for</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>tracker-token</td>
              <td>Your private link, so you stay signed in on this device.</td>
            </tr>
            <tr>
              <td>tracker-token-before</td>
              <td>Your previous private link, kept briefly while a new one is being set up.</td>
            </tr>
            <tr>
              <td>tracker-copy</td>
              <td>A copy of your tracker, so it opens quickly and works offline.</td>
            </tr>
            <tr>
              <td>tracker-outbox</td>
              <td>Changes you made offline, waiting to be saved when you’re back online.</td>
            </tr>
            <tr>
              <td>tracker-view</td>
              <td>The tab, list and sort order you last used.</td>
            </tr>
            <tr>
              <td>demo-progress, demo-listings</td>
              <td>What you mark if you try the tracker without signing up. This stays on your device and is never sent to us. If you later sign up and open your tracker on the same device, it is copied into your tracker and removed from the device.</td>
            </tr>
            <tr>
              <td>my-university</td>
              <td>Your university, if you choose one without signing up.</td>
            </tr>
            <tr>
              <td>asked-timings</td>
              <td>That you’ve answered whether to share how long firms take to reply, so you aren’t asked again.</td>
            </tr>
            <tr>
              <td>trackr-practice</td>
              <td>Your scores on the online test practice drills, so you can see your best and your weak spots. This stays on your device and is never sent to us.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>6.3 One more item is kept so we can tell where sign-ups come from, rather than for a service you asked for. If you arrive by a link with a label on it (such as a society’s, or a friend’s invite code), or from another website, <code>trackr-arrival</code> keeps that label and the other website’s name (for example linkedin.com) on your device for up to 30 days. Nothing else is in it: not who you are, nor which pages you looked at. It is sent to us only if you sign up, as part of “where you came from” (section 3), and is never used for advertising or shared. The first label is kept: a later one doesn’t replace it. After 30 days it is deleted the next time you visit, and never sent. Alongside it, <code>trackr-visits</code> lists the labels this device has already arrived with, and when, so that each visit is counted only once (section 3); it is never sent, and entries go after 30 days. You can remove it at any time by clearing the site’s data in your browser settings. If your browser blocks storage, nothing is kept and the site works the same; in a private window, it goes when you close the window.</p>
      <p>6.4 If you use Paste an invite email, the email is read on your device, by the page itself. It is never sent to us or anyone else, and it isn’t kept: it goes when you close the panel. Only what you then save (the stage, the date and the line for your notes) is stored, like anything else you put in your tracker (section 3).</p>
      <p>6.5 The site also uses a service worker, a standard browser feature that keeps copies of the site’s own pages, styles and fonts so it loads quickly and works offline. It does not hold your personal data beyond what is listed above.</p>
      <p>6.6 You can remove all of this at any time by clearing the site’s data in your browser settings. You will then need your private link, from any of our emails, to open your tracker again on that device.</p>
      <h2 id="emails">7. Emails we send</h2>
      <p>7.1 We only send emails that are part of the service:</p>
      <ul>
        <li>your sign-in link, when you ask for it, and one reminder if you don’t open it;</li>
        <li>the daily or weekly emails, if you have them switched on; and</li>
        <li>occasional notices about important changes to the service, this policy or the terms.</li>
      </ul>
      <p>7.2 We do not send marketing emails, and we do not let anyone else email you.</p>
      <p>7.3 You can switch off the daily and weekly emails at any time, using the link at the bottom of any of them, the Unsubscribe button your mail app shows, or in Settings. You will not receive any regular emails until you have opened your first sign-in link, which confirms the address is yours.</p>
      <p>7.4 We do not add tracking pixels to our emails, and we do not track whether you open them or click their links.</p>
      <h2 id="sharing">8. Who we share it with</h2>
      <p>8.1 We do not sell, rent or trade your personal data. We do not share it with employers, recruiters, universities, advertisers or data brokers.</p>
      <p>8.2 We use the following providers, called processors, to run the service. They handle it only to provide their service to us, under their own terms, which include commitments to keep it secure and confidential.</p>
      <div className="table-scroll" role="region" aria-label="Who we share it with" tabIndex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Provider</th>
              <th scope="col">What they do</th>
              <th scope="col">Data involved</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Cloudflare, Inc.</td>
              <td>Hosts the site and its database, runs the AI model for Find programmes for you (Workers AI), protects the site from attacks, and provides Web Analytics.</td>
              <td>All of the data described in this policy, and visitors’ IP addresses.</td>
            </tr>
            <tr>
              <td>Resend (Plus Five Five, Inc.)</td>
              <td>Sends sign-in links.</td>
              <td>Email address, name, and the content of each email.</td>
            </tr>
            <tr>
              <td>Brevo</td>
              <td>Sends the daily and weekly emails and feedback forwarded to Ahmad, and sign-in links when Resend is busy or unavailable.</td>
              <td>Email address, name, and the content of each email.</td>
            </tr>
            <tr>
              <td>Amazon Web Services, Inc. (Amazon SES)</td>
              <td>Sends any of our emails as a last backup, if the others are busy or unavailable.</td>
              <td>Email address, name, and the content of each email.</td>
            </tr>
            <tr>
              <td>Apple (iCloud Mail)</td>
              <td>Sends any of our emails as a final backup if the others are busy, and hosts Ahmad’s inbox, where forwarded feedback arrives.</td>
              <td>Email address, name, the content of each email, and feedback.</td>
            </tr>
            <tr>
              <td>GitHub, Inc.</td>
              <td>Runs the scheduled job that checks listings each morning and prepares and sends the emails.</td>
              <td>Email address, name, settings, university, saved searches and tracker contents. These are processed while the job runs and are not stored in the code repository. Email addresses are partly hidden in the job’s logs.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>8.3 We may also disclose personal data where the law requires it, for example to comply with a court order. We may also do so where it is necessary to protect the rights, property or safety of our users, ourselves or others.</p>
      <p>8.4 If the service is ever transferred to someone else, your data would be transferred with it only if they agree to protect it as this policy describes. We would tell you beforehand, giving you the chance to delete your tracker first.</p>
      <h2 id="transfers">9. Transfers outside the UK</h2>
      <p>9.1 Our providers are based in, or store data in, the United States, the European Union and other countries outside the UK. Cloudflare’s network operates worldwide.</p>
      <p>9.2 Where personal data is transferred outside the UK, it is protected by a safeguard recognised under UK law. Examples are UK adequacy regulations (including the UK Extension to the EU-US Data Privacy Framework, where the provider is certified under it) and the International Data Transfer Agreement or Addendum, where these are included in the provider’s terms. You can ask us for more information about these safeguards.</p>
      <h2 id="retention">10. How long we keep it</h2>
      <p>10.1 We keep personal data only for as long as it is needed for the purposes in <a href="#use">section 4</a>.</p>
      <div className="table-scroll" role="region" aria-label="How long we keep it" tabIndex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">How long</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Your account, settings, university and tracker contents</td>
              <td>Until you delete your tracker, or ask us to. If we close the service, we will delete them within 30 days of closing it.</td>
            </tr>
            <tr>
              <td>Dates your applications moved on, if you share them</td>
              <td>About 13 months. They are deleted straight away if you turn sharing off or delete your tracker, and drop out of the figures shown within a few hours.</td>
            </tr>
            <tr>
              <td>A sign-up that was never confirmed</td>
              <td>Kept so that signing up again finds the same tracker. No regular emails are ever sent to it. Ask us and we’ll delete it.</td>
            </tr>
            <tr>
              <td>Sign-up requests, with their IP addresses</td>
              <td>About two days. They are then deleted automatically.</td>
            </tr>
            <tr>
              <td>Suggestion records, with their IP addresses</td>
              <td>About two days. They are then deleted automatically. What you wrote is never stored by us.</td>
            </tr>
            <tr>
              <td>Feedback sent while signed in</td>
              <td>Until you delete your tracker, or ask us to delete it.</td>
            </tr>
            <tr>
              <td>Feedback sent without signing in, and emails you send us</td>
              <td>For as long as needed to deal with them, and in any case no longer than two years. Ask us and we’ll delete them sooner.</td>
            </tr>
            <tr>
              <td>Records of emails sent, held by our email providers</td>
              <td>For the period set by each provider’s own retention policy.</td>
            </tr>
            <tr>
              <td>Data held for a legal claim</td>
              <td>Until the claim is resolved.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>10.2 When you choose Delete my tracker in Settings, your email address, name, university, settings, tracker contents, saved searches, any dates you shared, feedback sent while signed in, sign-up requests and suggestion records are deleted straight away. Your private links stop working at the same moment.</p>
      <p>10.3 Two things are not removed by Delete my tracker, and we will delete them if you ask: copies of feedback already forwarded to Ahmad’s inbox, and feedback you sent without signing in.</p>
      <p>10.4 Our hosting provider keeps short-term recovery copies of the database for a limited period, after which deleted data is gone permanently. Data in a recovery copy is not used for any purpose, and is only ever restored to recover from a fault.</p>
      <p>10.5 Anything stored on your own device stays there until you clear it (see <a href="#device">section 6</a>).</p>
      <h2 id="security">11. How we protect it</h2>
      <p>11.1 We take appropriate technical and organisational measures to protect your personal data. They include:</p>
      <ul>
        <li>encrypted connections (HTTPS) for every page and request;</li>
        <li>private links made from 256 bits of randomness, which cannot practically be guessed;</li>
        <li>the option to replace your private link at any time, which stops the old link and your calendar link working straight away;</li>
        <li>limits on how often sign-ups and feedback can be sent, to stop automated abuse;</li>
        <li>a strict content security policy, which stops the site loading scripts from anywhere other than itself and Cloudflare’s analytics;</li>
        <li>service keys and passwords kept in the encrypted secret stores of Cloudflare and GitHub, never in the code; and</li>
        <li>access to the database restricted to Ahmad and the automated jobs that run the service.</li>
      </ul>
      <p>11.2 Your private link works like a password: anyone who has it can open and change your tracker. Please keep it to yourself. If you think someone else has it, open Settings and choose Make a new link.</p>
      <p>11.3 No system is perfectly secure. If a personal data breach happens that is likely to put your rights and freedoms at risk, we will report it to the Information Commissioner’s Office within 72 hours of becoming aware of it, as the law requires. If the risk to you is high, we will also tell you without undue delay.</p>
      <h2 id="rights">12. Your rights</h2>
      <p>12.1 Under UK data protection law, you have the right:</p>
      <ul>
        <li><strong>to be informed</strong> about how your personal data is used, which is what this policy does;</li>
        <li><strong>of access</strong>: to get a copy of the personal data we hold about you;</li>
        <li><strong>to rectification</strong>: to have inaccurate or incomplete data corrected. You can change most of it yourself in your tracker and Settings;</li>
        <li><strong>to erasure</strong>: to have your data deleted. You can do this yourself with Delete my tracker;</li>
        <li><strong>to restrict processing</strong>: to ask us to pause using your data, for example while a complaint is looked into;</li>
        <li><strong>to data portability</strong>: to receive the data you gave us in a structured, commonly used, machine-readable format, such as JSON or CSV, or have it sent to someone else;</li>
        <li><strong>to object</strong> to processing based on legitimate interests. We will stop unless we have compelling legitimate grounds that override your interests, or need the data for a legal claim; and</li>
        <li><strong>in relation to automated decision-making</strong>, explained in <a href="#automated">section 13</a>.</li>
      </ul>
      <p>12.2 To use any of these rights, email <a href="mailto:info@ahmadstrackr.me">info@ahmadstrackr.me</a>. Using them is free. If a request is clearly unfounded or excessive, we may charge a reasonable fee or refuse it, and we will explain why.</p>
      <p>12.3 To protect your data, we may need to confirm that a request comes from you. We will normally do this by replying to the email address on your tracker. We will only ask for what is needed.</p>
      <p>12.4 We will respond within one month of receiving your request. If a request is complex, or you send several, we may extend this by up to two further months. If we do, we will tell you within the first month and explain why.</p>
      <p>12.5 Some rights have exceptions. If we cannot fully meet a request, we will explain why.</p>
      <h2 id="automated">13. Automated decisions</h2>
      <p>13.1 We do not make decisions about you based solely on automated processing that have legal or similarly significant effects on you.</p>
      <p>13.2 The service does automatically choose which listings appear in your emails, based on your settings, saved searches and university. This has no legal or similarly significant effect, and you can change it at any time in Settings.</p>
      <p>13.3 We never assess your suitability for any job or programme, and we never pass anything about you to employers.</p>
      <p>13.4 Find programmes for you uses an AI model to choose listings that match what you describe. Its picks are only suggestions, can be wrong, and have no legal or similarly significant effect.</p>
      <h2 id="age">14. Age</h2>
      <p>14.1 The service is meant for students at, or about to start, university. You must be 16 or over to sign up. We do not knowingly collect personal data from anyone under 16.</p>
      <p>14.2 If you believe someone under 16 has signed up, please tell us and we will delete their data.</p>
      <h2 id="links">15. Other websites</h2>
      <p>15.1 Listings link to employers’ and job sites’ own pages, and our test preparation page links to practice sites. When you follow a link, you leave our site. Your use of the other site is governed by its own privacy policy, and we are not responsible for how it handles your data.</p>
      <h2 id="changes">16. Changes to this policy</h2>
      <p>16.1 We may update this policy, for example when the service changes or the law does. The date at the top always shows when it was last updated.</p>
      <p>16.2 If we make a significant change, such as using your data for a new purpose or adding a new provider, we will email you before it takes effect wherever reasonably practicable.</p>
      <p>16.3 Earlier versions are available on request.</p>
      <h2 id="complaints">17. Questions and complaints</h2>
      <p>17.1 If you have a question or concern about how your data is handled, please contact us first at <a href="mailto:info@ahmadstrackr.me">info@ahmadstrackr.me</a>. We will do our best to put it right.</p>
      <p>17.2 You also have the right to complain at any time to the UK’s data protection regulator, the Information Commissioner’s Office (ICO), at <a href="https://ico.org.uk/make-a-complaint/">ico.org.uk/make-a-complaint</a>. Its website also lists its phone number and postal address.</p>
      </div>
      </div>
    </Page>
  );
}
