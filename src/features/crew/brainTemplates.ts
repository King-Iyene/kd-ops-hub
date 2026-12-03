// Starter topics for the company brain. Each one is a topic the agents already read first; the owner fills it in. Nothing is saved until he presses Save.

export interface BrainTemplate { topic: string; label: string; why: string; body: string }

export const BRAIN_TEMPLATES: BrainTemplate[] = [
  {
    topic: 'voice', label: 'My writing voice',
    why: 'Agents that write as you (emails, replies, drafts) follow this.',
    body: 'HOW I WRITE\nTone: \nLength: \nOpen with: \nClose with: \nWords I use: \nWords I never use: \nExample of a message I would send:\n',
  },
  {
    topic: 'stances', label: 'Confirmed stances',
    why: 'Settled positions the team must not reopen or contradict.',
    body: 'SETTLED POSITIONS (do not reopen; ask me first if you think one is wrong)\n1. \n2. \n3. \n',
  },
  {
    topic: 'job-map', label: 'Job map',
    why: 'Who owns which job, so work goes to the right person first time.',
    body: 'WHO OWNS WHAT\nPayroll: \nTax and filings: \nInvoices and clients: \nHiring: \nSoftware and fixes: \nAnything not listed: ask Hale.\n',
  },
  {
    topic: 'rolodex', label: 'Rolodex',
    why: 'The people and companies the team deals with, and who they are.',
    body: 'PEOPLE AND COMPANIES\nName | Company | What they do for us | How to reach them | Notes\n',
  },
];

/** The template for a topic, or null. */
export const templateFor = (topic: string) => BRAIN_TEMPLATES.find((t) => t.topic === topic) ?? null;
