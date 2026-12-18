// Scenarios from a spring week or internship, each with four responses
// written here from best to worst (the key), shown in a random order.
// The key is our judgement, based on what these tests say they look for:
// ownership, honesty, asking early, keeping the right people informed,
// working with others and resilience. Each has a short reason.

export const BANK = [
  {
    s: "You notice that a figure you put in a client slide yesterday was wrong. The deck went to your manager this morning and hasn’t been sent to the client yet.",
    r: ["Tell your manager straight away, with the corrected figure and which slides it affects.", "Fix the figure in your copy and send your manager the updated deck with a note on what changed.", "Wait to see whether anyone notices before the deck goes out, then mention it if they do.", "Say nothing: it’s a small number and fixing it now would draw attention to your mistake."],
    why: "Owning the mistake quickly, with the fix ready, protects the client and your manager. Quietly swapping the file leaves your manager unaware of what changed.",
  },
  {
    s: "Your team leader asks you to finish a piece of analysis by 5pm. At 2pm you realise it will take until at least 7pm.",
    r: ["Tell your team leader now, explain how far you’ve got and ask what matters most to deliver by 5pm.", "Finish the most important parts by 5pm and send them, flagging what’s still to come.", "Keep going and hope to speed up, then explain at 5pm.", "Send whatever you have at 5pm without saying it’s incomplete."],
    why: "Raising it early gives your leader the choice. Delivering the key parts is good, but deciding the priorities alone is riskier than asking.",
  },
  {
    s: "On a group task, one member hasn’t contributed and the deadline is tomorrow. The others are getting frustrated.",
    r: ["Speak to them privately, ask if something is getting in the way and agree a part they can finish tonight.", "Suggest the group splits what’s left and lets them pick a piece.", "Take on their part yourself so the work gets done.", "Tell the assessor the person isn’t pulling their weight."],
    why: "A private, curious conversation solves the problem and keeps the team working. Taking it all on yourself works short term but isn’t sustainable; going over their head first damages trust.",
  },
  {
    s: "A senior colleague asks you to start on an urgent task, but you’re already halfway through something your manager said was a priority.",
    r: ["Explain your current priority to the senior colleague and check with your manager which should come first.", "Ask the senior colleague how urgent it is and whether it can wait until you’ve finished.", "Drop your manager’s task and do the senior colleague’s, as they’re more senior.", "Agree to both and try to do them at the same time without telling anyone."],
    why: "Conflicting priorities are your manager’s call. Clarifying urgency helps, but switching silently leaves someone let down.",
  },
  {
    s: "You overhear two colleagues discussing a client’s confidential deal in a busy café.",
    r: ["Quietly let them know they can be overheard, and suggest they continue back in the office.", "Mention it to them later in the office so they’re careful next time.", "Ignore it: it isn’t your conversation.", "Tell your friends about the deal, since it’s been discussed in public anyway."],
    why: "Confidentiality matters now, so a discreet word in the moment is best. Mentioning it later is better than nothing; passing it on is a serious breach.",
  },
  {
    s: "You’re asked to present your team’s findings tomorrow, and you’re nervous because you didn’t do the analysis behind one section.",
    r: ["Ask the teammate who did that section to walk you through it today and prepare questions you might get.", "Read their notes carefully tonight and prepare as best you can.", "Ask whether someone else can present that section instead.", "Present it as best you can and guess if you’re asked anything difficult."],
    why: "Getting the knowledge from the person who has it is the most reliable preparation. Handing it off can be reasonable but misses the chance to step up; guessing to a client is risky.",
  },
  {
    s: "Your manager gives you feedback that your emails are too long. You think they’re thorough.",
    r: ["Thank them, ask for an example of what good looks like and try the shorter style.", "Try writing shorter emails and ask in a week whether they’re better.", "Explain why you think detail is important, and carry on as before.", "Agree, but don’t change anything: it’s a matter of style."],
    why: "Taking feedback well means understanding it and acting on it. Explaining your view is fine, but ignoring the feedback isn’t.",
  },
  {
    s: "A client emails you directly with a question you think you know the answer to, but you’re not certain.",
    r: ["Acknowledge the email, say you’ll come back shortly, and check the answer with your manager first.", "Forward it to your manager and ask how they’d like to respond.", "Reply with your best answer and add that you’ll confirm it.", "Answer confidently: a quick reply looks good to the client."],
    why: "A holding reply keeps the client informed while you make sure the answer is right. A wrong answer sent confidently is hard to take back.",
  },
  {
    s: "You find out that a teammate has copied part of their work from a public report without saying so, in work going to a client.",
    r: ["Talk to them, explain the risk and suggest they credit the source or rewrite it before it goes out.", "Tell your manager so it can be fixed before it reaches the client.", "Rewrite that section yourself without mentioning it.", "Leave it: it’s their section, not yours."],
    why: "Raising it with the teammate first gives them the chance to fix it; your manager needs to know if they won’t. Fixing it silently hides the problem.",
  },
  {
    s: "At the end of a long day, your manager asks if anyone can stay late to help finish a pitch. You have plans you made weeks ago.",
    r: ["Explain your plans, offer to help for the next hour and to pick up anything left first thing tomorrow.", "Offer to help remotely later tonight if needed.", "Cancel your plans without saying anything about them.", "Leave without responding to the request."],
    why: "Being honest about constraints while offering what you can is the most balanced response. Cancelling is willing but not sustainable; ignoring the request isn’t acceptable.",
  },
  {
    s: "You’re given a task with instructions you don’t fully understand. Your manager seems very busy.",
    r: ["Write down your specific questions and ask your manager for two minutes to go through them.", "Ask a colleague who has done similar work before going to your manager.", "Start the task and work out what you can on your own.", "Do it the way that seems right to you and hope it matches what was wanted."],
    why: "Short, specific questions respect a busy manager’s time and prevent wasted work. A colleague can help, but the person who set the task knows what they want.",
  },
  {
    s: "You make a mistake in a spreadsheet that a colleague then used in their own work, and their numbers are now wrong too.",
    r: ["Tell the colleague straight away, give them the corrected figures and check whether anyone else used them.", "Correct the spreadsheet and send it round with a note on what changed.", "Correct the spreadsheet quietly so future versions are right.", "Wait for the colleague to notice the problem."],
    why: "Fixing the knock-on effects matters as much as fixing the source. A quiet correction leaves wrong numbers in circulation.",
  },
  {
    s: "During an assessment day group exercise, one candidate dominates and others can’t get a word in.",
    r: ["Suggest the group hears from everyone on the next point, and invite a quieter member to share.", "Make your own points clearly when you can and build on others’ ideas.", "Stay quiet to avoid conflict.", "Talk over the dominant candidate to make sure you’re heard."],
    why: "Bringing others in shows leadership and teamwork. Making your own points is fine; competing to be loudest helps no one.",
  },
  {
    s: "You’re asked to do some research and find a source that contradicts what your manager told the client last week.",
    r: ["Show your manager the source privately and explain why it might matter.", "Include it in your research with a note on the difference.", "Leave the source out to avoid embarrassing your manager.", "Tell the client directly that the earlier information may be wrong."],
    why: "Your manager needs to know, and should decide how to handle it with the client. Going to the client yourself bypasses them; hiding it risks the client relying on wrong information.",
  },
  {
    s: "A colleague asks you to help with their work, but you’re already struggling to finish yours on time.",
    r: ["Explain you’re tight on time, and offer to help once yours is done or suggest someone who may be free.", "Give them ten minutes now to point them in the right direction.", "Say yes and take it on, then work late to do both.", "Say you’re too busy and leave it there."],
    why: "Being honest about capacity while still helping where you can is best. A flat refusal is unhelpful; overcommitting risks both pieces of work.",
  },
  {
    s: "In your first week you notice a process that seems slow and could be done faster with a simple spreadsheet.",
    r: ["Learn why it’s done that way, then suggest your idea to your manager with an example.", "Build the spreadsheet in your own time and show it to the team.", "Keep quiet: you’re new and it isn’t your place.", "Start using your own method without telling anyone."],
    why: "Understanding the reason first, then suggesting improvements, shows initiative and judgement. Changing a process alone can cause problems you didn’t foresee.",
  },
  {
    s: "Your manager praises you in a team meeting for work that was mostly done by a teammate.",
    r: ["Thank them and say clearly in the meeting that your teammate did most of it.", "Mention it to your manager afterwards so the teammate gets credit.", "Thank your teammate privately later.", "Accept the praise and say nothing."],
    why: "Giving credit at once and in front of the same people is fair and honest. Correcting it privately later is better than leaving it.",
  },
  {
    s: "A deadline is moved forward by two days and your team is worried it can’t be done.",
    r: ["Help the team list what must be done, agree priorities and tell the manager what’s realistic.", "Work extra hours to get as much done as possible.", "Tell the manager the new deadline is impossible.", "Wait to see how things go before raising any concerns."],
    why: "A clear plan and an honest conversation about scope is the most constructive response. Hard work helps, but without a plan it may not be enough.",
  },
  {
    s: "You receive an email meant for someone else, containing salary details for your team.",
    r: ["Tell the sender at once, delete it and don’t share what you saw.", "Delete it and say nothing.", "Forward it to the person it was meant for.", "Read it and mention it to a colleague you trust."],
    why: "The sender needs to know so they can deal with the breach. Forwarding it spreads it further; sharing it is a serious breach of trust.",
  },
  {
    s: "You’re unsuccessful in a task you put a lot of work into, and your manager is disappointed.",
    r: ["Ask what you could have done differently and agree what you’ll change next time.", "Reflect on it yourself and try harder next time.", "Explain the reasons it wasn’t your fault.", "Avoid the subject and hope it’s forgotten."],
    why: "Seeking specific feedback turns a setback into progress. Explaining circumstances can be fair, but leading with blame doesn’t help.",
  },
];

function paper(r) {
  return r.shuffle(BANK).slice(0, 15).map((item) => {
    const order = r.shuffle([0, 1, 2, 3]); // display position -> key rank
    const items = order.map((k) => item.r[k]);
    const keyByDisplay = [0, 1, 2, 3].map((rank) => order.indexOf(rank)); // best..worst as display indices
    return {
      kind: "rank",
      stem: item.s,
      items,
      points: 10,
      okAt: 1,
      score(resp) {
        // Each place a response sits away from where the key puts it costs 1.25 points.
        let d = 0;
        resp.forEach((disp, place) => (d += Math.abs(keyByDisplay.indexOf(disp) - place)));
        return Math.max(0, 10 - d * 1.25);
      },
      showResp: (resp) => resp.map((k) => String.fromCharCode(65 + k)).join(", "),
      rightText: keyByDisplay.map((k) => String.fromCharCode(65 + k)).join(", "),
      explain: item.why,
      topic: "Scenarios",
    };
  });
}

export default {
  id: "situational-judgement",
  name: "Situational judgement",
  kind: "paper",
  before: "There’s no trick: rank the responses by how effective they’d be, from most to least.",
  formats: [
    {
      id: "standard",
      label: "The standard form",
      facts: ["15 scenarios", "15:00 cap", "rank four responses"],
      blurb: "The real tests are untimed but record how long you take, so this one shows the clock and stops at 15 minutes.",
      time: 900,
      build: paper,
      result: ({ answers }) => ({ showPct: true, lines: [["Scenarios ranked", answers.filter((a) => a && !a.skipped).length], ["Perfect orders", answers.filter((a) => a && a.pts === 10).length]] }),
    },
  ],
};
