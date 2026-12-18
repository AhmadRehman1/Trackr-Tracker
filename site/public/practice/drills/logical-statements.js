// A few statements about a group, then one to judge: always, sometimes or
// never true. Every answer is computed, not keyed by hand: the drill tries
// every arrangement of people the statements allow (which of the eight
// combinations of three groups have anyone in them, and where the named
// person sits) and checks the claim in each one.

const THEMES = [
  [
    { subj: "analysts", one: "analyst", pl: "are analysts", plNeg: "are not analysts", sg: "is an analyst", neg: "is not an analyst" },
    { subj: "people who work late", one: "one who works late", pl: "work late", plNeg: "do not work late", sg: "works late", neg: "does not work late" },
    { subj: "people who take the train", one: "one who takes the train", pl: "take the train", plNeg: "do not take the train", sg: "takes the train", neg: "does not take the train" },
  ],
  [
    { subj: "traders", one: "trader", pl: "are traders", plNeg: "are not traders", sg: "is a trader", neg: "is not a trader" },
    { subj: "people who drink coffee", one: "one who drinks coffee", pl: "drink coffee", plNeg: "do not drink coffee", sg: "drinks coffee", neg: "does not drink coffee" },
    { subj: "people who live in London", one: "one who lives in London", pl: "live in London", plNeg: "do not live in London", sg: "lives in London", neg: "does not live in London" },
  ],
  [
    { subj: "interns", one: "intern", pl: "are interns", plNeg: "are not interns", sg: "is an intern", neg: "is not an intern" },
    { subj: "people who speak French", one: "one who speaks French", pl: "speak French", plNeg: "do not speak French", sg: "speaks French", neg: "does not speak French" },
    { subj: "people who drive to work", one: "one who drives to work", pl: "drive to work", plNeg: "do not drive to work", sg: "drives to work", neg: "does not drive to work" },
  ],
  [
    { subj: "managers", one: "manager", pl: "are managers", plNeg: "are not managers", sg: "is a manager", neg: "is not a manager" },
    { subj: "people at the offsite", one: "one at the offsite", pl: "are at the offsite", plNeg: "are not at the offsite", sg: "is at the offsite", neg: "is not at the offsite" },
    { subj: "people who play chess", one: "one who plays chess", pl: "play chess", plNeg: "do not play chess", sg: "plays chess", neg: "does not play chess" },
  ],
];
const NAMES = ["Priya", "Tom", "Amara", "Leo", "Sofia", "Kwame", "Mei", "Daniel"];

// A statement is [type, x, y]: all, no, some, someNot (x, y are 0..2), or
// is/isnt for the named person (x only).
function holds([type, x, y], mask, person) {
  const X = 1 << x, Y = 1 << (y ?? 0);
  const regions = [];
  for (let reg = 0; reg < 8; reg++) if (mask & (1 << reg)) regions.push(reg);
  switch (type) {
    case "all":
      return regions.every((reg) => !(reg & X) || reg & Y);
    case "no":
      return regions.every((reg) => !(reg & X && reg & Y));
    case "some":
      return regions.some((reg) => reg & X && reg & Y);
    case "someNot":
      return regions.some((reg) => reg & X && !(reg & Y));
    case "is":
      return !!(person & X);
    case "isnt":
      return !(person & X);
  }
}

function verdict(premises, claim) {
  let t = 0, f = 0;
  for (let mask = 1; mask < 256; mask++) {
    // Every group has someone in it.
    if (![0, 1, 2].every((g) => [...Array(8).keys()].some((reg) => mask & (1 << reg) && reg & (1 << g)))) continue;
    for (let person = 0; person < 8; person++) {
      if (!(mask & (1 << person))) continue;
      if (!premises.every((p) => holds(p, mask, person))) continue;
      holds(claim, mask, person) ? t++ : f++;
    }
  }
  if (t + f === 0) return null; // the premises contradict each other
  return t && f ? 1 : t ? 0 : 2;
}

function say([type, x, y], cats, name) {
  const X = cats[x], Y = cats[y];
  switch (type) {
    case "all":
      return `All ${X.subj} ${Y.pl}.`;
    case "no":
      return `No ${X.one} ${Y.sg}.`;
    case "some":
      return `Some ${X.subj} ${Y.pl}.`;
    case "someNot":
      return `Some ${X.subj} ${Y.plNeg}.`;
    case "is":
      return `${name} ${X.sg}.`;
    case "isnt":
      return `${name} ${X.neg}.`;
  }
}

function randomStatement(r, general) {
  if (!general && r.chance(0.5)) return [r.pick(["is", "isnt"]), r.int(0, 2)];
  const [x, y] = r.shuffle([0, 1, 2]);
  return [r.pick(["all", "all", "no", "some", "someNot"]), x, y];
}

function item(r, nPremises, want) {
  const cats = r.pick(THEMES);
  const name = r.pick(NAMES);
  for (let tries = 0; tries < 400; tries++) {
    const premises = [["is", r.int(0, 2)]];
    while (premises.length < nPremises) premises.push(randomStatement(r, true));
    const claim = randomStatement(r, false);
    if (premises.some((p) => p.join() === claim.join())) continue;
    const v = verdict(premises, claim);
    if (v === null || (want != null && v !== want)) continue;
    const text = premises.map((p) => say(p, cats, name));
    return {
      context: () => {
        const box = document.createElement("div");
        box.className = "exhibit prose premises";
        for (const t of text) {
          const p = document.createElement("p");
          p.textContent = t;
          box.append(p);
        }
        return box;
      },
      stem: `Taking the statements above as true: “${say(claim, cats, name)}”`,
      reviewStem: `${text.join(" ")} Claim: ${say(claim, cats, name)}`,
      options: ["Always true", "Sometimes true", "Never true"],
      answer: v,
      optionsClass: "is-row",
      topic: `${nPremises} statements`,
      explain: v === 1 ? "The statements allow arrangements where the claim holds and others where it doesn’t." : v === 0 ? "In every arrangement the statements allow, the claim holds." : "No arrangement the statements allow makes the claim true.",
    };
  }
  return item(r, nPremises, null);
}

function paper(r) {
  const plan = [2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4];
  const wants = r.shuffle([0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2]);
  return plan.map((n, k) => item(r, n, wants[k]));
}

export default {
  id: "logical-statements",
  name: "Logical statements",
  kind: "paper",
  before: "Take the statements as true even if they sound odd, and use nothing else you know.",
  formats: [{ id: "standard", label: "The standard form", facts: ["16 items", "10:00", "always, sometimes or never true", "easiest first"], time: 600, build: paper }],
};
