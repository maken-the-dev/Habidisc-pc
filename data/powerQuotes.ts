/**
 * Quotes from "The 48 Laws of Power" by Robert Greene
 * Wisdom for personal growth and mastery
 */

export interface PowerQuote {
  id: number;
  quote: string;
  author: string;
}

export const POWER_QUOTES: PowerQuote[] = [
  { id: 1, quote: 'Make your masters appear more brilliant than they are and you will attain the heights of power.', author: 'Robert Greene' },
  { id: 2, quote: 'Keep people off-balance and in the dark by never revealing the purpose behind your actions.', author: 'Robert Greene' },
  { id: 3, quote: 'The more you say, the more likely you are to say something foolish.', author: 'Robert Greene' },
  { id: 4, quote: 'Everything is judged by its appearance; what is unseen counts for nothing.', author: 'Robert Greene' },
  { id: 5, quote: 'The unfortunate sometimes draw misfortune on themselves; they will also draw it on you.', author: 'Robert Greene' },
  { id: 6, quote: 'When asking for help, appeal to people\'s self-interest, never to their mercy or gratitude.', author: 'Robert Greene' },
  { id: 7, quote: 'The greatest danger occurs at the moment of victory. Crush your enemy completely.', author: 'Robert Greene' },
  { id: 8, quote: 'Too much circulation makes the price go down. The more you are seen, the more common you appear.', author: 'Robert Greene' },
  { id: 9, quote: 'Humans are creatures of habit. If you are predictable, you give them power over you.', author: 'Robert Greene' },
  { id: 10, quote: 'Some people will infect you with their instability. Choose your victims and opponents carefully.', author: 'Robert Greene' },
  { id: 11, quote: 'Intensity defeats extensity every time. Focus your energy on your strongest point.', author: 'Robert Greene' },
  { id: 12, quote: 'Do not accept the roles that society foists on you. Re-create yourself by forging a new identity.', author: 'Robert Greene' },
  { id: 13, quote: 'People have an overwhelming desire to believe in something. Give them a cause to follow.', author: 'Robert Greene' },
  { id: 14, quote: 'If you are unsure of a course of action, do not attempt it. Your doubts will be evident.', author: 'Robert Greene' },
  { id: 15, quote: 'By planning to the end you will not be overwhelmed by circumstances.', author: 'Robert Greene' },
  { id: 16, quote: 'The truth is often avoided because it is ugly and unpleasant. Never appeal to truth and reality.', author: 'Robert Greene' },
  { id: 17, quote: 'Everyone has a weakness, a gap in the castle wall. Find it and use it to your advantage.', author: 'Robert Greene' },
  { id: 18, quote: 'The way you carry yourself will determine how you are treated. Carry yourself like royalty.', author: 'Robert Greene' },
  { id: 19, quote: 'By acknowledging a petty problem you give it existence and credibility. Ignore it.', author: 'Robert Greene' },
  { id: 20, quote: 'Striking imagery and grand symbolic gestures create the aura of power.', author: 'Robert Greene' },
  { id: 21, quote: 'If you make a show of going against the times, flaunting your unconventional ideas, people will hate you.', author: 'Robert Greene' },
  { id: 22, quote: 'What is offered for free is dangerous. It usually involves a trick or a hidden obligation.', author: 'Robert Greene' },
  { id: 23, quote: 'Coercion creates a reaction that will eventually work against you. Seduce others into wanting to move in your direction.', author: 'Robert Greene' },
  { id: 24, quote: 'Appearing better than others is always dangerous, but most dangerous of all is to appear to have no faults.', author: 'Robert Greene' },
  { id: 25, quote: 'By taking a shape, you open yourself to attack. Be adaptable, flexible, and on the move.', author: 'Robert Greene' },
  { id: 26, quote: 'Boldness strikes fear into hearts. Hesitation creates gaps that timidity will fill.', author: 'Robert Greene' },
  { id: 27, quote: 'Be the master of your own image. Forge your identity through constant reinvention.', author: 'Robert Greene' },
  { id: 28, quote: 'The ending is everything. Plan all the way to it, taking into account all obstacles.', author: 'Robert Greene' },
  { id: 29, quote: 'How you present yourself to the world will reflect how the world perceives you.', author: 'Robert Greene' },
  { id: 30, quote: 'Conserve your forces and energies. Focus them where they will have the greatest impact.', author: 'Robert Greene' },
];

/**
 * Get a random quote that hasn't been shown yet
 * @param shownQuoteIds Array of quote IDs that have already been shown
 * @returns A random unshown quote, or null if all have been shown
 */
export function getRandomUnshownQuote(shownQuoteIds: number[]): PowerQuote | null {
  const unshownQuotes = POWER_QUOTES.filter(
    quote => !shownQuoteIds.includes(quote.id)
  );

  if (unshownQuotes.length === 0) {
    // All quotes have been shown, return null to trigger reset
    return null;
  }

  const randomIndex = Math.floor(Math.random() * unshownQuotes.length);
  return unshownQuotes[randomIndex];
}

/**
 * Get total number of quotes available
 */
export function getTotalQuotesCount(): number {
  return POWER_QUOTES.length;
}

