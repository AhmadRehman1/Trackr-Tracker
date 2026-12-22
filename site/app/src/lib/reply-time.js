/** How long a firm usually takes to reply, in words: "12 days", "5 weeks" once it's past three. */
export const replyIn = (days) => (days === 1 ? "a day" : days <= 21 ? `${days} days` : `${Math.round(days / 7)} weeks`);
