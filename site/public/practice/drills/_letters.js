// Letter series for the speed papers: each letter stands for its place in
// the alphabet (A = 1), and the rule works on those numbers.
const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const L = (n) => A[(((n - 1) % 26) + 26) % 26];

export function letterSeries(r) {
  const kind = r.pick(["step", "grow", "skip", "pair", "mixed"]);
  let terms, next, rule;
  if (kind === "step") {
    const a = r.int(1, 10), d = r.pick([2, 3, 4, 5, -2, -3]);
    const s = Array.from({ length: 6 }, (_, i) => a + (d < 0 ? 20 : 0) + d * i);
    terms = s.slice(0, 5).map(L); next = L(s[5]); rule = `Move ${Math.abs(d)} letters ${d > 0 ? "on" : "back"} each time.`;
  } else if (kind === "grow") {
    const a = r.int(1, 4);
    const s = [a]; for (let i = 1; i < 6; i++) s.push(s[i - 1] + i);
    terms = s.slice(0, 5).map(L); next = L(s[5]); rule = "The gaps grow by one: 1, 2, 3, 4, 5.";
  } else if (kind === "skip") {
    const a = r.int(1, 6), b = r.int(14, 20), d = r.pick([1, 2, 3]);
    const s = Array.from({ length: 7 }, (_, i) => (i % 2 ? b - d * ((i - 1) / 2) : a + d * (i / 2)));
    terms = s.slice(0, 6).map(L); next = L(s[6]); rule = `Two series take turns: one moves ${d} on, the other ${d} back.`;
  } else if (kind === "pair") {
    const a = r.int(1, 8), d = r.pick([1, 2, 3]);
    const s = Array.from({ length: 5 }, (_, i) => a + d * i);
    terms = s.slice(0, 4).map((x) => L(x) + L(x + 1)); next = L(s[4]) + L(s[4] + 1); rule = `Pairs of neighbours, each pair starting ${d} on from the last.`;
  } else {
    const a = r.int(1, 8), d = r.pick([2, 3]);
    const s = Array.from({ length: 6 }, (_, i) => a + d * i);
    terms = s.slice(0, 5).map((x, i) => (i % 2 ? String(x) : L(x))); next = String(s[5]); rule = `A letter, then a number for a letter’s place, in turn, moving ${d} on each time: the sixth is the number ${s[5]}.`;
  }
  return { stem: `${terms.join(",  ")},  ?`, answer: next, text: true, rightText: next, explain: rule, topic: "Letter series", hint: "Type the letters or the number." };
}
