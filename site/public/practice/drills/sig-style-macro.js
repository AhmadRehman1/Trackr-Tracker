import { fmt, numberOptions } from "../engine.js";

// Equity and macro reasoning: what moves when rates, inflation, currencies
// or earnings change, plus the sums a trader does on the desk.

const CONCEPT = [
  { s: "A central bank raises rates by more than the market expected. What usually happens first?", o: ["Short-dated government bond yields rise", "Long-dated bond prices rise", "The currency weakens", "Bank shares fall because margins shrink"], a: 0, why: "Short yields track the policy rate most closely, so they reprice at once. A surprise hike usually strengthens the currency." },
  { s: "Inflation comes in well above forecast. Which asset is most likely to fall?", o: ["A long-dated fixed-rate government bond", "An inflation-linked bond", "A commodity index", "A short-term deposit rolled each month"], a: 0, why: "Higher inflation pushes up expected rates and erodes fixed coupons; long duration means the biggest price fall." },
  { s: "A UK exporter sells mostly in dollars. Sterling falls 10% against the dollar. What happens to its sterling revenue, all else equal?", o: ["It rises", "It falls", "It stays the same", "It depends only on UK interest rates"], a: 0, why: "Each dollar earned now converts into more pounds." },
  { s: "The yield curve inverts (short yields above long). What is it most often read as?", o: ["A sign the market expects rates to fall, often ahead of a slowdown", "A sign of rising inflation expectations", "A sign the central bank will raise rates further", "A sign that bank lending margins are widening"], a: 0, why: "Long yields below short ones mean rates are expected to fall, which usually happens in a slowdown." },
  { s: "Two firms earn the same profit. One has much more debt. If interest rates rise, whose share price is hit harder, all else equal?", o: ["The firm with more debt", "The firm with less debt", "Both the same", "Neither, since profits are equal"], a: 0, why: "Higher interest costs come straight out of the indebted firm’s earnings." },
  { s: "Oil prices jump. Which sector’s shares are most likely to fall?", o: ["Airlines", "Oil producers", "Oilfield services", "Tanker owners"], a: 0, why: "Fuel is one of an airline’s largest costs." },
  { s: "A company reports earnings in line with forecasts but cuts its outlook for next year. What usually happens to its shares?", o: ["They fall", "They rise", "They don’t move, since earnings matched", "They rise, then the company buys back shares"], a: 0, why: "Prices reflect expected future earnings; the guidance cut lowers those." },
  { s: "Government bond yields fall sharply. Which tends to benefit most?", o: ["Long-duration growth shares", "Banks", "Short-term cash funds", "Insurers selling annuities"], a: 0, why: "Lower discount rates raise the value of profits far in the future the most." },
];

function bondPrice(r) {
  const dur = r.pick([4, 5, 7, 8, 10]), dy = r.pick([0.25, 0.5, 0.75, 1]), up = r.chance(0.5);
  const v = -dur * dy * (up ? 1 : -1);
  const { options, answer } = numberOptions(r, v, { traps: [-v, dy * (up ? 1 : -1), -dur * dy * 100 * (up ? 1 : -1) / 10, v / 2], dp: 2, show: (x) => `${x > 0 ? "+" : ""}${fmt(x, 2)}%` });
  return { stem: `A bond has a modified duration of ${dur}. Its yield ${up ? "rises" : "falls"} by ${dy === 1 ? "1 percentage point" : `${dy} percentage points`}. Roughly how much does its price change?`, options, answer, topic: "Rates", explain: `Price change ≈ −duration × yield change = −${dur} × ${up ? "" : "−"}${dy} = ${fmt(v, 2)}%.` };
}
function realRate(r) {
  const n = r.pick([3, 4, 4.5, 5, 5.25]), i = r.pick([2, 2.5, 3, 3.5, 6].filter((x) => x !== n));
  const v = n - i;
  const { options, answer } = numberOptions(r, v, { traps: [n + i, i - n, n / i, n], dp: 2, show: (x) => `${fmt(x, 2)}%` });
  return { stem: `A deposit pays ${n}% a year and inflation is ${i}%. Roughly what is the real return?`, options, answer, topic: "Rates", explain: `Real ≈ nominal − inflation = ${n} − ${i} = ${fmt(v, 2)}%.` };
}
function pe(r) {
  const price = r.pick([24, 30, 36, 45, 60, 72]), eps = r.pick([1.5, 2, 2.4, 3, 4]);
  const v = price / eps;
  const { options, answer } = numberOptions(r, v, { traps: [eps / price * 100, price * eps, v * 2], dp: 1, show: (x) => fmt(x, 1) });
  return { stem: `A share trades at £${price} and earns £${eps} a share. What is its price-to-earnings ratio?`, options, answer, topic: "Equities", explain: `${price} ÷ ${eps} = ${fmt(v, 1)}.` };
}
function cross(r) {
  const gbpusd = r.pick([1.25, 1.27, 1.3, 1.32]), eurusd = r.pick([1.05, 1.08, 1.1, 1.12]);
  const v = gbpusd / eurusd;
  const { options, answer } = numberOptions(r, +v.toFixed(4), { traps: [eurusd / gbpusd, gbpusd * eurusd, gbpusd - eurusd + 1], dp: 4, show: (x) => fmt(x, 4) });
  return { stem: `GBP/USD is ${gbpusd} and EUR/USD is ${eurusd}. What is GBP/EUR (euros per pound)?`, options, answer, topic: "Currencies", explain: `Pounds to dollars, then dollars to euros: ${gbpusd} ÷ ${eurusd} = ${fmt(v, 4)}.` };
}
function divYield(r) {
  const price = r.pick([20, 25, 40, 50, 80]), div = r.pick([0.8, 1, 1.2, 2, 2.5]);
  const v = (100 * div) / price;
  const { options, answer } = numberOptions(r, v, { traps: [price / div, (100 * price) / div / 10, v * 2], dp: 2, show: (x) => `${fmt(x, 2)}%` });
  return { stem: `A share costs £${price} and pays £${div} a year in dividends. What is its dividend yield?`, options, answer, topic: "Equities", explain: `${div} ÷ ${price} = ${fmt(v, 2)}%.` };
}

function paper(r) {
  const calc = [bondPrice, realRate, pe, cross, divYield].map((f) => f(r));
  const con = r.shuffle(CONCEPT).slice(0, 5).map((c) => {
    const order = r.shuffle([0, 1, 2, 3]);
    return { stem: c.s, options: order.map((k) => c.o[k]), answer: order.indexOf(c.a), explain: c.why, topic: "Market reasoning" };
  });
  return r.shuffle([...calc, ...con]);
}

export default {
  id: "sig-style-macro",
  name: "Equity and macro test",
  kind: "paper",
  before: "Half the questions are desk sums, half are about what moves markets. A calculator is allowed.",
  formats: [{ id: "standard", label: "The standard form", facts: ["10 questions", "23:00", "calculator", "move back and forth"], time: 1380, nav: "free", calculator: true, build: paper }],
};
