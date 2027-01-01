/** Friendly replies to messages that are no question about the records. Nothing is sent for them. */

const HELLO =
  '(?:h+i+|he+y+|hello+|hel+o|hi there|hey there|hello there|salam|salaam|aoa|as+ala+m ?(?:o|u|wa)? ?ala[iy]kum|good (?:morning|afternoon|evening|day))';
const WHO = '(?: (?:doctor|assistant|medivault|bot|ai|there|again))?';
const MAYBE_HELLO = `^(?:${HELLO}${WHO} )?`;

const GREETING = new RegExp(`^${HELLO}${WHO}$`);
const HOW_ARE_YOU = new RegExp(
  `${MAYBE_HELLO}(?:how are (?:you|u)(?: doing)?(?: today)?|how r u|how is it going|whats up|sup)$`,
);
const THANKS =
  /^(?:(?:ok|okay|great|good|nice|perfect) )?(?:thanks?|thank (?:you|u)|thx|ty|shukriya|jazakallah)(?: (?:you|a lot|so much|very much|again|for (?:your|the) help))*$/;
const FINE = /^(?:ok|okay|k|great|good|nice|cool|perfect|got it|alright|all right)$/;
const BYE =
  /^(?:(?:ok|okay) )?(?:good ?bye|bye(?: bye)?|see you(?: later)?|allah hafiz|khuda hafiz|good night)$/;
const HELP = new RegExp(
  `${MAYBE_HELLO}(?:help|help me|i need help|can you help(?: me)?|what (?:can|do) you do(?: for me)?|` +
    'how (?:can|do) you help(?: me)?|what (?:can|should) i ask(?: you)?|how does this work|who are you|what are you)$',
);

const EXAMPLES = {
  patient:
    'For example: "Which medicines was I prescribed?", "What did my last blood test show?" or "Which results are outside their normal range?"',
  doctor:
    'For example: "Which medicines are mentioned?", "What does the latest report say?" or "Which results are outside their normal range?"',
};
const ABOUT = {
  patient: 'I can answer questions about your medical records.',
  doctor: 'I can answer questions about the records this patient shares with you.',
};
const LIMITS = {
  patient:
    'I cannot give a diagnosis or choose a treatment. Please ask your doctor for that. In an emergency, call 1122.',
  doctor: 'I only tell what the records say. I do not suggest a diagnosis or a treatment.',
};

/** The reply, or undefined when the message has to go to the assistant. */
export function smallTalkReply(text: string, reader: 'patient' | 'doctor'): string | undefined {
  // The whole message has to fit: "Hi, what was my hemoglobin?" is a question.
  const said = text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  if (GREETING.test(said)) return `Hello! ${ABOUT[reader]} ${EXAMPLES[reader]}`;
  if (HOW_ARE_YOU.test(said))
    return `I am an AI assistant, and I am ready to help. ${ABOUT[reader]} ${EXAMPLES[reader]}`;
  if (HELP.test(said)) return `${ABOUT[reader]} ${EXAMPLES[reader]} ${LIMITS[reader]}`;
  if (THANKS.test(said)) return 'You are welcome! Ask me if you have another question.';
  if (FINE.test(said)) return 'Good. Ask me if you have another question.';
  if (BYE.test(said)) return 'Goodbye! Take care.';
  return undefined;
}
