// Tags for each listing (site/app/src/lib/tags.js has the list): the area
// it's in ("Investment banking", "Quant"), the kind of firm ("Boutique
// bank", "Big Four") and who it's for ("Women", "Social mobility"), so the
// list can be filtered and searched by them. Worked out from the title, the
// firm's name and the details, never from a description, which mentions
// every division a firm has.

import { TAGS } from "../site/app/src/lib/tags.js";

// The area a title names. Tested on the title in lower case.
const AREA = [
  [
    "Investment banking",
    /investment[\s-]*bank|\bibd?\b|\bm\s?&\s?a\b|\bm and a\b|mergers|acquisitions|corporate finance|(?<!private )capital markets|\b[ed]cm\b|leveraged finance|acquisition finance|\blev ?fin\b|(?:financial|strategic|m&a|global|investment banking|corporate) advisory|restructuring|coverage banking|global banking|\bgcib\b|\bcib\b|corporate (?:and|&) investment bank|(?<!corporate |commercial |retail |business |transaction |private |consumer |personal |digital |customer )\bbanking (?:analyst|summer|off|intern|division|programme)|^banking\b|\bnatural resources\b|\bfig\b|\btmt\b|syndicate/,
  ],
  [
    "Markets and trading",
    /(?<!private |public |capital |money |digital |energy markets? |go[\s-]to[\s-])\bmarkets?\b(?! research| intelligence| access)|sales\s*(?:and|&)?\s*trading|\bs\s?&\s?t\b|\btrad(?:ing|er|ers)\b|fixed income|\bequities\b|\bficc\b|commodit|\bcurrenc|\bfx\b|derivatives|structuring|\bstructured (?:products|trading|credit)|\brates\b|credit (?:trading|sales)|market[\s-]*mak|\bsales trader|\bxva\b|\bdelta one\b|\bprime (?:services|brokerage)\b/,
  ],
  ["Quant", /\bquant(?!um|ity|ities)|\bstrats?\b|systematic|algorithmic|\balgo\b|\bmathematic(?!s, physics)/],
  [
    "Asset management",
    /asset manag|investment manag|fund manag|portfolio (?:manag|analy|construct)|multi[\s-]*asset|public markets|investment (?:office|team|analyst|specialist|solutions|stewardship|research)|stewardship|\binvesting\b|responsible investment|fund (?:selection|research)|\bequity investment|fixed income investment|client portfolio/,
  ],
  ["Hedge funds", /hedge fund/],
  ["Private equity", /private equity|\bpe\b|buy[\s-]*out|growth equity|private (?:markets|capital|credit|investments?|debt)|infrastructure invest|secondaries|\bfund of funds\b/],
  ["Venture capital", /\bventures?\b|\bvc\b/],
  ["Wealth management", /wealth|private bank|private client|financial planning|financial advi[sc]|family office|paraplann/],
  [
    "Corporate banking",
    /corporate banking|commercial banking|business banking|transaction banking|global (?:payments|transaction)|trade finance|cash management|\blending\b|\bpayments\b|treasury services|corporate (?:and|&) commercial|relationship manag/,
  ],
  ["Research and economics", /(?<!user |market |ux |customer |clinical )\bresearch\b|econom|\bmacro\b|\bstrategist\b/],
  ["Risk and compliance", /\brisks?\b|compliance|financial crime|\baml\b|\bkyc\b|fraud|regulat|\bconduct\b|anti[\s-]*money/],
  ["Audit and accounting", /\baudit|forensic|(?<!quality |marine |product )assurance|accounting|accountan|\bacca\b|\baca\b|\bcima\b|(?<!corporate |structured |leveraged |acquisition |trade |project |sustainable |quantitative |asset |real estate |infrastructure )\bfinance (?:function|team|department|graduate|placement|intern|analyst|summer)|financial (?:control|accounting|reporting|analyst)|product control|\btreasury\b|\bfp\s?&\s?a\b|controller|^finance\b|\bcorporate finance and accounting\b/],
  ["Tax", /\btax/],
  ["Deals", /\bdeals?\b|transaction services|valuations?|due diligence|deal advisory|\bstrategy and transactions\b|\bturnaround\b/],
  ["Consulting", /consult|(?<!investment |trading |portfolio |quant |quantitative )\bstrategy\b|transformation|management advis|\bparthenon\b/],
  ["Actuarial", /actuar/],
  ["Insurance", /insur|underwrit|reinsur|\bclaims\b|\bbrok(?:ing|er|ers|erage)\b(?<!prime brok\w*)|lloyd['’]?s market|\bspecialty\b/],
  [
    "Technology",
    /technolog|\btech\b|software|engineer(?:ing)? (?:intern|placement|summer)|software engineer|developer|\bdev ?ops\b|\bsre\b|cyber|cloud|(?:it|cloud|technology|network|digital|software) infrastructure|infrastructure (?:engineer|architect|developer|support)|full[\s-]*stack|front[\s-]*end|back[\s-]*end|platform engineer|systems? (?:engineer|developer)|\bprogramm(?:er|ing)\b|information security|\bsecurity engineer|digital(?! marketing)|\bqa\b|\btest(?:ing)? engineer/,
  ],
  ["Data and AI", /\bdata\b(?! cent(?:er|re))|analytics|machine learning|\bml\b|\bai\b|artificial intelligence|\bnlp\b|\bllm/],
  ["Operations", /operations|\bops\b|middle office|back office|settlements|client services|fund services|custody/],
  ["Real estate", /real estate|(?<!intellectual )\bpropert(?:y|ies)\b|\breit\b|real assets/],
  // "Impact" only as in impact investing ("Global Impact", KKR's fund), not "Impact Week" or "make an impact".
  ["Sustainability", /\besg\b|sustainab|climate|net zero|\bgreen\b|\bimpact (?:invest\w*|funds?|capital|equity|partners|ventures)\b|\b(?:global|social|environmental|positive) impact\b|energy transition/],
  ["Marketing", /marketing|(?<!tele|wireless |satellite |optical |data )communications(?! (?:engineer|system|network))|\bbrand (?:management|marketing|strategy|innovation)|\bpr\b|\bsocial media\b/],
  [
    "Engineering",
    /mechanical|electrical|electronic engineer|chemical engineer|civil engineer|manufactur|structural engineer|process engineer|materials (?:science|engineer)|mechatronic|production engineer|design engineer|project engineer|engineering (?:placement|intern|summer|year|industrial|undergraduate)|(?<!software |data |machine learning |ml |platform |systems |site reliability |security |devops |cloud |front[\s-]*end |back[\s-]*end |full[\s-]*stack |test |qa )\bengineer(?:ing)?\b/,
  ],
];

// Words in a firm's name that say what it is. Tested on the name in lower case.
const FIRM_TYPES = [
  [
    "Bank",
    /goldman|j\.?\s?p\.?\s?morgan|jpmorgan|morgan stanley|bank of america|\bbofa\b|^citi(?:\b|group)|barclays|deutsche bank|\bubs\b|hsbc|nomura|bnp|soci[ée]t[ée] g[ée]n[ée]rale|\bsocgen\b|cr[ée]dit agricole|natixis|\bmufg\b|\bsmbc\b|mizuho|santander|lloyds banking|natwest|standard chartered|wells fargo|\brbc\b|royal bank|scotiabank|\btd (?:securities|bank)\b|\bbmo\b|\bcibc\b|\bing\b|abn amro|rabobank|commerzbank|jefferies|macquarie|investec|close brothers|nationwide|virgin money|metro bank|coutts|bny|state street|northern trust|\bbank\b|building society|unicredit|intesa|bbva|nordea|\bdnb\b|danske|\bseb\b|handelsbanken|\bkbw\b|stifel|cantor|\bclsa\b|btg pactual|arbuthnot|\bc\. ?hoare\b|\bweatherbys\b|\bbanco\b|\bbanque\b/,
  ],
  [
    "Boutique bank",
    /lazard|rothschild|evercore|\bpjt\b|moelis|centerview|perella|houlihan|greenhill|guggenheim|robey warshaw|qatalyst|ondra|gleacher|arma partners|ardea|piper sandler|william blair|lincoln international|raymond james|\bdc advisory|alantra|clearwater international|clearwater corporate|\bgca\b|hawkpoint|\bkpmg corporate finance\b|harris williams|baird|\bpwp\b|\bgoodbody\b|numis|panmure|peel hunt|cavendish|liberum|\bfinncap\b|canaccord|\bshore capital\b|zeus capital|singer capital|cenkos|berenberg|\bstephens\b|rede partners|park hill|campbell lutyens|evelyn partners corporate/,
  ],
  [
    "Trading firm",
    /jane street|optiver|\bimc\b|susquehanna|\bsig\b|flow traders|\bxtx\b|hudson river|jump trading|\bdrw\b|five rings|citadel securities|maven securities|akuna|da vinci|tower research|virtu|old mission|mako|keyrock|wintermute|\bjump\b|tibra|\bbelvedere\b|\bvivienne court\b|\bxr trading\b|eagle seven|quantlab|\bhrt\b|\bpeak6\b|\bwolverine\b|\bmarex\b|flowdesk|\bvitol\b|trafigura|\bgunvor|centalion\b|mercuria|engelhart|hartree partners/,
  ],
  [
    "Hedge fund",
    /\bcitadel\b(?! securities)|millennium|point72|\bman group|marshall wace|balyasny|brevan howard|bridgewater|two sigma|d\.?\s?e\.?\s?shaw|squarepoint|\bqube\b|qube research|g-research|capula|rokos|winton|lansdowne|egerton|arrowstreet|\baqr\b|schonfeld|exodus ?point|eisler|verition|quadrature|gsa capital|graham capital|aspect capital|systematica|caxton|tudor|elliott|sculptor|\bpolar capital\b|hutchin hill|cfm\b|capital fund management|tci fund|bluecrest|\bhedge\b|\boxford asset\b|\bcantab\b|\bkinetic partners\b|\bfolger\b|\bdymon\b|\bgarda\b|\bparallax\b/,
  ],
  [
    "Asset manager",
    /blackrock|fidelity|schroders|\bm\s?&\s?g\b|\bpimco\b|vanguard|legal (?:&|and) general|\blgim\b|aberdeen|abrdn|jupiter|ninety one|janus henderson|baillie gifford|invesco|columbia threadneedle|royal london|aviva investors|insight investment|newton investment|\bt\.? ?rowe\b|wellington management|capital group|amundi|alliancebernstein|federated hermes|liontrust|artemis|ruffer|nuveen|pgim|neuberger|state street global|ssga|generation investment|asset management|investment management|investment managers|\binvestors\b|\bpartners capital\b|rathbones|st\.? james['’]?s place|brewin|quilter|evelyn partners|\bwealth\b|\bimpax\b|\bterra firma\b|\bfundsmith\b|\bpictet\b|\bjulius baer\b|\bmorningstar investment\b|\bmarathon asset\b|\bstonehage\b|barings|franklin templeton|blackfinch|\bgic\b|australiansuper|\b7im\b|\bpension fund\b|\buss\b|railpen|\bborder to coast\b|\bdimensional\b|\bsarasin\b|\bwaverton\b|\btroy asset\b/,
  ],
  [
    "Private equity or VC",
    /blackstone|\bkkr\b|carlyle|apollo (?:global|management|capital)|^apollo$|\btpg\b|bain capital|\bcvc\b|\beqt\b|permira|apax|cinven|bc partners|\b3i\b|\bicg\b|intermediate capital|partners group|\bares\b|\bhg\b|hgcapital|bridgepoint|advent international|warburg pincus|general atlantic|silver lake|hellman|cd\s?&\s?r|clayton,? dubilier|brookfield|ardian|coller|harbourvest|pantheon|inflexion|\bldc\b|livingbridge|vitruvian|charterhouse|triton|nordic capital|\bpai partners\b|\bastorg\b|\bexponent\b|\bgraphite capital\b|\bforesight\b|\boctopus\b|\bindex ventures\b|\baccel\b|balderton|atomico|sequoia|localglobe|seedcamp|\bnotion capital\b|\bmmc ventures\b|\bventures?\b|\bprivate equity\b|\bequity partners\b|\bcapital partners\b|\bgrowth capital\b/,
  ],
  ["Big Four", /^(?:deloitte|pwc|pricewaterhousecoopers|kpmg|ey|ernst (?:&|and) young)\b/],
  [
    "Accountancy firm",
    /^bdo\b|grant thornton|^rsm\b|forvis mazars|^mazars\b|^pkf\b|^crowe\b|^moore\b|saffery|azets|menzies|kreston|haysmac|buzzacott|price bailey|johnston carmichael|gerald edelman|^mha\b|mercer (?:&|and) hole|lubbock fine|blick rothenberg|kingston smith|accountants|dains|bishop fleming|hillier hopkins|albert goodman|ryecroft glenton|^uhy\b|frazier (?:&|and) deeter|\bchartered accountants\b|^ct:/,
  ],
  [
    "Consultancy",
    /mckinsey|\bbcg\b|boston consulting|^bain\b(?! capital)|bain (?:&|and) company|oliver wyman|oc\s?&\s?c|l\.?e\.?k\.?\b|kearney|roland berger|accenture|capgemini|simon[\s-]kucher|strategy&|parthenon|alvarez (?:&|and) marsal|\bfti\b|frontier economics|oxera|compass lexecon|\bzs\b|newton europe|\bcapco\b|baringa|elixirr|pa consulting|\bconsult|\bteneo\b|\bmarakon\b|\bcornerstone research\b|\bnera\b|\bcharles river\b|\bberkeley research\b|\bkroll\b|\bmott macdonald\b/,
  ],
  [
    "Tech company",
    /^google\b|^alphabet\b|^meta\b|^amazon\b|^aws\b|^microsoft\b|^apple\b|bending spoons|crowdstrike|autodesk|expedia|salesforce|^oracle\b|^ibm\b|palantir|graphcore|^arm\b|snowflake|databricks|datadog|atlassian|spotify|^uber\b|deliveroo|ocado|cloudflare|figma|^hp\b|^nvidia\b|^intel\b|^cisco\b|^sap\b|^adobe\b|^tiktok\b|^bytedance\b|^netflix\b|^linkedin\b|electronic arts|epic games|^samsung\b|^sony\b|^qualcomm\b|^dell\b|^vmware\b|^workday\b|servicenow|^twilio\b|^shopify\b|^canva\b|^notion\b|^openai\b|^anthropic\b|deepmind|^runna\b|^monday\.com\b|^freshworks\b|^moloco\b|^incident\.io\b|^axon\b|^altera\b/,
  ],
  [
    "Insurer",
    /\baviva\b(?! investors)|\baxa\b|allianz|zurich|\bprudential\b|phoenix group|hiscox|beazley|lloyd['’]?s(?! banking|['’]? register)|\bchubb\b|\baig\b|swiss re|munich re|hannover re|admiral|direct line|\brsa\b|\bqbe\b|markel|\bbrit\b|canopius|lancashire|\barch (?:capital|insurance)|liberty (?:mutual|specialty)|tokio marine|sompo|ms amlin|\baon\b|\bmarsh\b|\bwtw\b|willis|(?<!farr (?:&|and) )gallagher|howden(?! \(a chart)|lockton|insurance|assurance|\bconvex\b|allstate|\benstar\b|\bcovea\b|\bnfu mutual\b|\bageas\b|\bsimplyhealth\b|\bbupa\b|\bl&g\b|\bascot\b|\bfidelis\b|\bhdi\b|\bgen re\b|\bpartnerre\b|\brenaissancere\b|\beverest\b|\bocean re\b|\bmcgill\b/,
  ],
  [
    "Fintech",
    /monzo|revolut|\bwise\b|stripe|starling|klarna|checkout\.com|gocardless|plaid|\bzopa\b|oaknorth|clearscore|lendable|\bcurve\b|moneybox|freetrade|trading ?212|etoro|funding circle|thought machine|\b10x\b|\btide\b|\bchip\b|\batom bank\b|\bkroo\b|pensionbee|nutmeg|marshmallow|\bcleo\b|yapily|truelayer|paddle|sumup|\bramp\b|\bbrex\b|adyen|worldpay|\bwealthify\b|\bpaypal\b|\bcoinbase\b|\bkraken\b|\bfintech\b|\bonfido\b|\bdivido\b|\bairwallex\b|\bpleo\b|\bspendesk\b|\bebury\b|\bzilch\b|\bbitpanda\b|copper\.co|\bdojo\b|\bvisa\b|mastercard|american express|\bamex\b/,
  ],
  [
    "Exchange or data firm",
    /\blseg\b|london stock exchange|intercontinental exchange|\bice\b|\bcme\b|euroclear|clearstream|\bcboe\b|tradeweb|marketaxess|bloomberg|s\s?&\s?p global|moody['’]?s|\bfitch\b|\bmsci\b|factset|morningstar|refinitiv|\blch\b|\bnasdaq\b|\beuronext\b|\bdeutsche b[öo]rse\b|\bsix group\b|\bpreqin\b|\bpitchbook\b|\bdealogic\b|\bmergermarket\b|\bion group\b/,
  ],
  [
    "Public sector",
    /bank of england|\bfca\b|financial conduct authority|\bpra\b|prudential regulation|hm treasury|\btreasury\b(?= )|civil service|government|national audit office|\bons\b|office for national statistics|debt management office|\becb\b|european central bank|\bimf\b|world bank|\bebrd\b|\bbis\b|british business bank|national wealth fund|\bnhs\b|\bhmrc\b|\bcma\b|competition and markets|\bofgem\b|\bofwat\b|\bofcom\b|\bpension protection fund\b|\bnest\b(?= pensions)|\bcentral bank\b|\bmonetary authority\b/,
  ],
];

// What a firm's type says about the area, when the title doesn't name one:
// a boutique's "Summer Analyst" is investment banking.
const AREA_OF_FIRM = {
  "Boutique bank": "Investment banking",
  "Trading firm": "Markets and trading",
  "Hedge fund": "Hedge funds",
  "Asset manager": "Asset management",
  "Private equity or VC": "Private equity",
  Consultancy: "Consulting",
  Insurer: "Insurance",
  "Accountancy firm": "Audit and accounting",
};

// Firms whose name says what area their programmes are in, when the title names none.
const AREA_OF_NAME = [
  ["Real estate", /real estate|propert|\bcbre\b|colliers|cushman|\bjll\b|knight frank|savills|carter jonas|british land|landsec|greystar|grosvenor|canary wharf|\bhines\b|\bsegro\b|derwent london|\bunite students\b|\bbritish property\b|\bstrutt\b|\bavison young\b|\bgerald eve\b|\blambert smith\b|\bbnp paribas real estate\b/],
  ["Actuarial", /actuar|\blcp\b|lane clark|barnett waddingham|hymans robertson|\bisio\b|\bxps\b|\bbarnett\b/],
  ["Private equity", /\binfra(?:structure)? (?:partners|investors|advisors|capital)|\bequitix\b|\bbgf\b/],
  ["Sustainability", /\bclimate\b|\bimpact (?:invest\w*|funds?|capital|equity|partners|ventures)\b|\bgreen\b|\brenewable/],
  // The Big Four's strategy arm.
  ["Consulting", /parthenon/],
];

// Who a programme is for, from its title or details ("Women", The Trackr's
// "Black Heritage/Social Mobility/Disability"). Only words that name the
// people it's for: "Minority Investments" isn't for ethnic minorities,
// "African Markets" isn't a Black heritage programme, and "take pride" or a
// "Trans-Atlantic" desk says nothing about LGBTQ+ students.
const GROUPS = [
  ["Women", /\bwom[ae]n['’]?s?\b|\bfemales?\b|\bgirls?\b/],
  [
    "Black heritage",
    /\bblack (?:heritage|talent|students?|british|interns?|undergraduates?|futures?|professionals?|excellence|founders|leaders?|achievers|scholars?|graduates?|in (?:business|finance|banking|tech|technology|markets|law|consulting|asset management|investing))\b|\bblack[\s-]+(?:and|&)[\s-]+(?:asian|minority)|african[\s-]*caribbean|\bblack african\b|\b(?:african|caribbean|black) heritage\b|\b10,?000 black interns\b/,
  ],
  [
    "Ethnic minorities",
    /\bethnic(?:ally)?[\s-]+(?:minorit|divers)|\bminority[\s-]+ethnic|\bbame\b|\bbme\b|\bminorit(?:y|ies) (?:backgrounds?|students|groups|communities|talent|candidates)\b|\bmulticultural\b|\bdiverse talent\b|\bpeople of colou?r\b/,
  ],
  ["Social mobility", /social mobility|socio[\s-]*economic|first[\s-]*generation|\bfirst[\s-]*gen\b|state school|widening (?:participation|access)|free school meals|low[\s-]*income|\bunderrepresented\b|\bunder[\s-]represented\b|\bsponsors for educational opportunity\b|\bseo london\b|\bupreach\b|\bnaturally talented\b|\bsutton trust\b|\bsmf\b|\baccess\b(?= programme)/],
  ["Disability", /\bdisab(?:led|ility|ilities)\b(?! insurance| benefits? (?:team|claims))|neuro[\s-]*(?:divers|inclusi)|\bneurodivergent\b|\bmyplus\b|\bautis/],
  ["LGBTQ+", /lgbt|\bqueer\b|\bpride (?:network|insight|programme|in (?:finance|business|banking|tech|the city))\b|\btransgender\b|\bnon[\s-]*binary\b|\btrans (?:and|&) non/],
];

// UK Engineering's listings (src/sectors.js) say more than their titles do. Science
// there is a lab, a field or a named subject; "Research" on its own is science
// too (at a bank it's equity research, which only UK Finance has).
const SCIENCE =
  /\bscien(?:ce|ces|tist|tists|tific)\b(?<!data scien\w+|computer science|actuarial science|decision science)|\b(?:bio(?:logy|logical|logics|chem\w*|medical|informatics|technology|tech|science\w*|physic\w*|stat\w*)|chemi(?:st|sts|stry|cal(?! engineer\w*))|physic(?:s|ist)|pharma\w*|genetic\w*|genomic\w*|neuro(?:science|logy)\w*|immun\w+|microbio\w*|toxicolog\w*|ecolog\w*|geolog\w*|geoscien\w*|metrolog\w*|agricultur\w*|agronom\w*|horticult\w*|clinical|formulation|assay|dmpk|vaccines?|oncolog\w*|protein\w*|laborator(?:y|ies)|r\s?&\s?d|environmental (?:sampling|monitoring|scien\w*)|food (?:tech\w*|scien\w*)|material(?:s)? scien\w*|translational medicine|diagnostics?|(?:infectious )?diseases?|qc|cmc|food technical)\b/;
const RESEARCH = /\bresearch\b(?! operations)/;
const SOFTWARE = /software|developer|\bdev ?ops\b|cyber|cloud|\bdata\b|machine learning|\bai\b|\bit\b(?= )|full[\s-]*stack|front[\s-]*end|back[\s-]*end|firmware|\bdigital\b|information security|programmer/;

// Not placements and internships: those can be in any company's legal team.
const AT_LAW_FIRMS = new Set(["Vacation scheme", "Spring week", "Insight day", "Insight programme", "Event", "Work experience"]);

/** What UK Engineering and UK Law add to a listing's areas. `found` is changed. */
function areasOfSectors(found, { title, sectors, kind, types }) {
  const only = (id) => sectors.length === 1 && sectors[0] === id;
  if (sectors.includes("engineering")) {
    // "Engineering Intern" at Thales isn't software, as it would be at a bank.
    if ((only("engineering") || (!/technolog/.test(title) && !types.some((t) => TECH_SIDE.has(t)))) && !SOFTWARE.test(title)) found.delete("Technology");
    const science = SCIENCE.test(title) || (!sectors.includes("finance") && RESEARCH.test(title) && !SOFTWARE.test(title));
    if (science) {
      found.add("Science and research");
      if (!sectors.includes("finance")) found.delete("Research and economics");
    }
    if (/engineer/.test(title) && !SOFTWARE.test(title) && !types.some((t) => TECH_SIDE.has(t))) found.add("Engineering");
    // A water firm's asset management is pipes, not funds.
    if (only("engineering")) found.delete("Asset management");
    // Nothing else says what it is: a "Placement Scheme 2027" from the engineering list, or an engineering consultancy's.
    if (only("engineering") && !AREA.some(([tag]) => tag !== "Consulting" && found.has(tag)) && !science) found.add("Engineering");
  }
  if (sectors.includes("law") && (only("law") || /\blaw\b|\blegal\b|vacation scheme|solicitor/.test(title))) {
    found.add("Law");
    // A vacation scheme or an insight day from the law list is at a law firm, unless it's the Big Four's or a bank's.
    if (only("law") && AT_LAW_FIRMS.has(kind) && types.length === 0) found.add("Law firm");
  }
}

// Firms whose "engineers" write software.
const TECH_SIDE = new Set(["Bank", "Trading firm", "Hedge fund", "Asset manager", "Fintech", "Exchange or data firm", "Tech company", "Insurer", "Consultancy", "Big Four", "Accountancy firm"]);

/** The types a firm's name matched, with the more particular ones winning: the Bank of England is public sector, not a bank. */
function firmTypesOf(matched, company) {
  for (const only of ["Public sector", "Big Four"]) if (matched.includes(only)) return [only];
  let types = matched;
  if (types.includes("Boutique bank")) types = types.filter((t) => t !== "Bank");
  if (types.includes("Hedge fund")) types = types.filter((t) => t !== "Asset manager" && t !== "Private equity or VC");
  if (types.includes("Trading firm")) types = types.filter((t) => t !== "Hedge fund");
  // An insurer's investment arm ("AXA Investment Managers", "Allianz Global Investors") is an asset manager.
  if (types.includes("Asset manager") && /investors|investment|asset management/.test(company)) types = types.filter((t) => t !== "Insurer");
  return types.slice(0, 2);
}

const KNOWN = new Set(TAGS.map((t) => t.tag));

/**
 * A listing's tags, in TAG_GROUPS's order: [] when nothing fits. `e` has
 * company, title, kind and details, as a source lists them.
 */
export function tagsFor(e) {
  const title = String(e.title ?? "").toLowerCase();
  // A job site's mix-up names the firm only in the title: "Summer Analyst" at "... (via Goldman Sachs, Inc.)".
  const via = /\(via ([^)]+)\)/.exec(title)?.[1] ?? "";
  const company = `${String(e.company ?? "").toLowerCase().trim()}${via ? ` ${via}` : ""}`.trim();
  const details = String(e.details ?? "").toLowerCase();
  const found = new Set();

  for (const [tag, pattern] of AREA) if (pattern.test(title)) found.add(tag);
  // "IT" only in capitals ("IT Audit Placement"): in lower case it's the word "it" ("Make it count"). Not in a title all in capitals.
  const original = String(e.title ?? "");
  if (/\bIT\b/.test(original) && /[a-z]/.test(original)) found.add("Technology");
  // "Software engineering" is technology, not engineering; a "Data Engineer" is data.
  if (found.has("Engineering") && (found.has("Technology") || found.has("Data and AI"))) found.delete("Engineering");
  const firmTypes = FIRM_TYPES.filter(([, pattern]) => pattern.test(company)).map(([tag]) => tag);
  // The Big Four's own names win over the words in them ("EY" isn't a bank; "KPMG" isn't a consultancy).
  const types = firmTypesOf(firmTypes, company);
  // At a bank, a trading firm or a tech company, "Engineering" is software ("Goldman Sachs Engineering"), as is "Support Engineer" anywhere.
  if (found.has("Engineering") && (types.some((t) => TECH_SIDE.has(t)) || /support engineer|solutions? engineer|sales engineer|\bda engineer/.test(title))) {
    found.delete("Engineering");
    found.add("Technology");
  }
  for (const t of types) found.add(t);
  // Only when the title names no area of its own.
  const areas = [...found].filter((t) => AREA.some(([tag]) => tag === t));
  if (areas.length === 0) for (const t of types) if (AREA_OF_FIRM[t]) found.add(AREA_OF_FIRM[t]);
  if (areas.length === 0) for (const [tag, pattern] of AREA_OF_NAME) if (pattern.test(company)) found.add(tag);
  // At a bank, "Sales" is sales and trading.
  if (types.includes("Bank") && /\bsales\b/.test(title) && !/marketing/.test(title)) found.add("Markets and trading");
  // A finance team ("Year in Industry Finance", "Summer Placement - Finance"), when nothing more specific fits.
  if (areas.length === 0 && /\bfinance\b|\bfinancial analyst\b/.test(title) && !/corporate finance|structured finance|leveraged finance|trade finance|project finance|sustainable finance|quantitative finance|asset finance/.test(title)) found.add("Audit and accounting");
  // A hedge fund's programme is about hedge funds, whatever it's called.
  if (types.includes("Hedge fund")) found.add("Hedge funds");

  // A firm's own board says nothing about lists, so a tech firm's lab role is read as engineering's would be.
  const sectors = e.sectors ?? [];
  areasOfSectors(found, { title, sectors: e.fromFirm && !sectors.includes("finance") ? [...sectors, "engineering"] : sectors, kind: e.kind, types });

  const who = `${title} ${details}`;
  for (const [tag, pattern] of GROUPS) if (pattern.test(who)) found.add(tag);

  return TAGS.map((t) => t.tag).filter((t) => found.has(t) && KNOWN.has(t));
}
