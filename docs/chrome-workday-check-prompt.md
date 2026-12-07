# Check the Workday firms in Chrome

You're checking job boards for Ahmad's Trackr (https://ahmadstrackr.me), a site for UK university students listing spring weeks, insight days, internships and placements. The 43 firms below post their programmes on Workday job boards, which block the site's automatic checks, so we read them by hand in a normal browser. Your job: list every UK student programme on each board.

Today is 7 December 2026. Programmes are mostly for 2027. A current first year started university in September 2026 and (on a 3-year course) graduates in 2029.

## For each board below

1. Open the board's address. Accept or dismiss any cookie banner. If it asks you to pick a language or country, choose English / United Kingdom.
2. Use the board's own search box. Search for each of these words in turn: **spring**, **insight**, **internship**, **intern**, **placement**, **summer analyst**, **off-cycle**, **discovery**. Where there's a location filter, set it to **United Kingdom**, or look only at results in the UK.
3. Open every result that is a programme for **university students in the UK**: spring weeks, insight days or programmes, summer or off-cycle internships, summer analyst programmes, placement years or industrial placements. Skip graduate schemes, apprenticeships, school-leaver schemes, MBA, PhD and experienced roles, and anything not in the UK.
4. On each programme's own page, record:
   - **title**: exactly as shown.
   - **url**: the address of that job's own page (it usually ends in a reference such as `_R123456` or `JR-0000123`).
   - **location**: the UK city or cities shown.
   - **kind**: one of `spring_week`, `insight`, `summer_internship`, `off_cycle_internship`, `placement`.
   - **deadline**: the closing date as YYYY-MM-DD if the page gives one, else leave blank.
   - **who_its_for**: `first_year` if it accepts first years (or "any year", or graduating 2029 or later); `penultimate` if it's for penultimate / 2nd-year students (graduating 2028); `final_or_grad` for final years or graduates; `not_stated` if it doesn't say.
   - **evidence**: a short quote supporting who_its_for, e.g. "graduating in 2028".
5. If a board has **no** UK student programmes right now, write one row for it with title `NONE`. If you **couldn't** read a board (security check you can't pass, error, login needed), write one row with title `NOT_CHECKED` and say why in evidence. Never create an account, log in, apply or submit anything.

Work through the boards in order. Save the file after every 10 boards so nothing is lost. It's fine to stop partway: say where you stopped.

## The boards

1. Marsh McLennan | https://mmc.wd1.myworkdayjobs.com/Careers
2. MUFG | https://mufgub.wd3.myworkdayjobs.com/MUFG-Careers
3. Citi | https://citi.wd5.myworkdayjobs.com/2
4. Morgan Stanley | https://ms.wd5.myworkdayjobs.com/External
5. Barclays | https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays
6. Deutsche Bank | https://db.wd3.myworkdayjobs.com/DBWebSite
7. Santander | https://santander.wd3.myworkdayjobs.com/santandercareers
8. Lloyds Banking Group | https://lbg.wd3.myworkdayjobs.com/lbg_Careers
9. NatWest Group | https://rbs.wd3.myworkdayjobs.com/RBS
10. State Street | https://statestreet.wd1.myworkdayjobs.com/Global
11. Northern Trust | https://ntrs.wd1.myworkdayjobs.com/northerntrust
12. Wells Fargo | https://wf.wd1.myworkdayjobs.com/WellsFargoJobs
13. RBC Capital Markets | https://rbc.wd3.myworkdayjobs.com/RBCGLOBAL1
14. BMO | https://bmo.wd3.myworkdayjobs.com/Campus
15. TD Securities | https://td.wd3.myworkdayjobs.com/TD_Bank_Careers
16. Macquarie Group | https://mq.wd3.myworkdayjobs.com/CareersatMQ
17. Rothschild & Co | https://rothschildandco.wd3.myworkdayjobs.com/Rothschildandco_Lateral
18. Moelis & Company | https://moelis.wd1.myworkdayjobs.com/Experienced-Hires
19. Houlihan Lokey | https://hl.wd1.myworkdayjobs.com/Campus
20. PJT Partners | https://pjtpartners.wd1.myworkdayjobs.com/Careers
21. Blackstone | https://blackstone.wd1.myworkdayjobs.com/Blackstone_Careers
22. Carlyle | https://carlyle.wd1.myworkdayjobs.com/Carlyle
23. BlackRock | https://blackrock.wd1.myworkdayjobs.com/BlackRock_Professional
24. Fidelity International | https://fil.wd3.myworkdayjobs.com/001
25. PIMCO | https://pimco.wd1.myworkdayjobs.com/pimco-careers
26. abrdn | https://abrdn.wd3.myworkdayjobs.com/abrdn
27. M&G | https://mgpru.wd3.myworkdayjobs.com/mandgprudential
28. Jupiter Asset Management | https://jupiteram.wd3.myworkdayjobs.com/Jupiter_Careers
29. Wellington Management | https://wellington.wd5.myworkdayjobs.com/Campus
30. Columbia Threadneedle | https://ameriprise.wd5.myworkdayjobs.com/Ameriprise
31. G-Research | https://gresearch.wd103.myworkdayjobs.com/G-Research
32. Brevan Howard | https://brevanhoward.wd3.myworkdayjobs.com/BH_ExternalCareers
33. Aviva | https://aviva.wd1.myworkdayjobs.com/External
34. Hiscox | https://hiscox.wd3.myworkdayjobs.com/Hiscox_External_Site
35. AIG | https://aig.wd1.myworkdayjobs.com/aig
36. LSEG | https://lseg.wd3.myworkdayjobs.com/Careers
37. S&P Global | https://spgi.wd5.myworkdayjobs.com/SPGI_Careers
38. CME Group | https://cmegroup.wd1.myworkdayjobs.com/cme_careers
39. Mastercard | https://mastercard.wd1.myworkdayjobs.com/Campus
40. Visa | https://visa.wd5.myworkdayjobs.com/Visa
41. Hargreaves Lansdown | https://hargreaveslansdown.wd3.myworkdayjobs.com/hargreaveslansdown
42. FTI Consulting | https://fticonsulting.wd108.myworkdayjobs.com/fticonsultingcareers
43. Accenture | https://accenture.wd103.myworkdayjobs.com/accentureCareers

## What to give back

A CSV file called `trackr-workday-check.csv` with these columns, one row per programme (and one NONE or NOT_CHECKED row for a board with nothing):

`firm,board_url,title,url,location,kind,deadline,who_its_for,evidence`

Then a short summary: how many programmes you found in total, how many boards had none, and any boards you couldn't check and why.
