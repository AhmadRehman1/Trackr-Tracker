import { choice, draw } from "./_quant.js";

// A quant research screen: maths and probability, then judgement about
// data, models and evidence, the questions a researcher answers every day.

const JUDGE = [
  { s: "A trading signal backtests with a Sharpe ratio of 4 over ten years. What should worry you most?", o: ["It may be overfitted or use data that wasn’t known at the time", "The Sharpe ratio is too low to trade", "Ten years is too long a test", "High Sharpe ratios always mean high leverage"], a: 0, why: "Results that good usually come from look-ahead bias or from trying many variants until one worked." },
  { s: "You test 100 signals that are all noise, at the 5% significance level. About how many look significant?", o: ["5", "0", "50", "95"], a: 0, why: "Each has a 5% chance of a false positive: about 5 in 100." },
  { s: "Two series are both trending up over time. Their correlation is 0.95. What can you conclude?", o: ["Very little: trending series correlate even when unrelated", "One causes the other", "They’ll keep moving together", "A regression of one on the other is reliable"], a: 0, why: "Shared trends produce high correlations between unrelated series (spurious regression)." },
  { s: "A model is 99% accurate at predicting fraud, which affects 1% of transactions. What is the problem?", o: ["Saying ‘never fraud’ would also be 99% accurate", "99% is too low for production", "Fraud is too rare to model", "Accuracy can’t be measured on transactions"], a: 0, why: "With a rare class, accuracy hides whether the model finds any fraud at all; look at precision and recall." },
  { s: "You only have data on funds that still exist today. What bias does that bring?", o: ["Survivorship bias: returns look better than they were", "Look-ahead bias", "Selection of the risk-free rate", "None, if the sample is large"], a: 0, why: "Funds that did badly closed and dropped out of the data." },
  { s: "Adding more features keeps improving a model’s fit on training data. What should you check?", o: ["Its performance on data it hasn’t seen", "That R² keeps rising", "That every feature is significant", "That training error reaches zero"], a: 0, why: "Training fit always improves with more features; only out-of-sample tests show if it generalises." },
  { s: "A strategy makes money on average but loses big once every few years. Which measure shows this best?", o: ["Maximum drawdown, or the skew of returns", "Average daily return", "The number of trades", "The correlation with the market"], a: 0, why: "Averages and volatility hide rare large losses; drawdown and skew show them." },
  { s: "You learn a price feed you used was adjusted for splits afterwards, using information from later dates. What is it?", o: ["Look-ahead bias", "Survivorship bias", "Overfitting", "Selection bias in your sample of days"], a: 0, why: "Using data that wasn’t available at the time is look-ahead bias." },
  { s: "Doubling the sample size does what to a sample mean’s standard error?", o: ["Divides it by √2", "Halves it", "Leaves it unchanged", "Doubles it"], a: 0, why: "Standard error is σ/√n." },
  { s: "Your signal’s returns are strongly autocorrelated day to day. What does that do to a naive t-statistic?", o: ["Overstates it, because the observations aren’t independent", "Understates it", "Nothing, since the mean is unchanged", "Makes it negative"], a: 0, why: "Positively correlated observations carry less independent information than their count suggests." },
  { s: "Which is the best evidence that a factor really predicts returns?", o: ["It works out of sample, in other markets, with a plausible reason", "It has a t-statistic above 2 in sample", "It works in the most recent year", "It is used by many funds"], a: 0, why: "Replication in new data and markets, with a mechanism, guards against data mining." },
  { s: "A correlation of −0.9 between two assets means what for a portfolio holding both?", o: ["They offset each other’s moves, cutting risk", "Holding both doubles the risk", "One will lose money", "Nothing, since correlation isn’t causation"], a: 0, why: "Strong negative correlation hedges: when one falls the other tends to rise." },
];

function paper(r) {
  const maths = draw(r, ["maxTwoDice", "reroll", "coinRun", "choose", "boys", "bayes", "varSum", "slope", "tStat", "exactHeads", "sameSuit", "geomSum"], 12).map((q) => choice(r, q));
  const judge = r.shuffle(JUDGE).map((c) => {
    const order = r.shuffle([0, 1, 2, 3]);
    return { stem: c.s, options: order.map((k) => c.o[k]), answer: order.indexOf(c.a), explain: c.why, topic: "Research judgement" };
  });
  const out = [];
  for (let i = 0; i < 12; i++) out.push(maths[i], judge[i]);
  return out;
}

export default {
  id: "sig-style-research",
  name: "Quant research test",
  kind: "paper",
  before: "A minute a question on average. Half are maths, half are about judging data and models.",
  formats: [{ id: "standard", label: "The standard form", facts: ["24 questions", "24:00", "no calculator", "move back and forth"], time: 1440, nav: "free", build: paper }],
};
