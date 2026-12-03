// Gap-first hiring: before anyone is hired, look at what the company needs done and which areas nobody on the team covers. Then write the interview brief for that gap.
import type { CrewAgent } from '../crewDb';

export interface Area { key: string; label: string; words: string[]; need: string }

/** The areas a company this size needs covered. An area is covered when some active agent's title, department or role mentions one of its words. */
export const AREAS: Area[] = [
  { key: 'payroll', label: 'Payroll and pay', words: ['payroll', 'pay run', 'salary', 'salaries'], need: 'Run and check payroll and payments each cycle, with every line itemised and every rate confirmed.' },
  { key: 'tax', label: 'Tax and filings', words: ['tax', 'filing', 'compliance', 'vat', 'paye'], need: 'Know every tax and filing deadline, prepare the numbers early and flag anything at risk.' },
  { key: 'finance', label: 'Finance and books', words: ['finance', 'books', 'accounting', 'controller', 'bookkeep'], need: 'Keep the books correct: income, expenses, invoices, reconciliations.' },
  { key: 'people', label: 'People and hiring', words: ['people', 'hr', 'hiring', 'recruit', 'onboarding'], need: 'Run hiring, onboarding, leave and reviews, and raise people risks early.' },
  { key: 'engineering', label: 'Software and fixes', words: ['engineer', 'software', 'developer', 'code', 'tech'], need: 'Find the cause of software problems and propose exact fixes.' },
  { key: 'operations', label: 'Operations', words: ['operations', 'ops', 'logistics', 'fleet', 'projects'], need: 'Watch what is late, blocked or expiring, and chase it.' },
  { key: 'marketing', label: 'Marketing and sales', words: ['marketing', 'sales', 'growth', 'brand', 'clients'], need: 'Turn clients and results into things to say and sell.' },
];

const hay = (a: Pick<CrewAgent, 'title' | 'department' | 'role' | 'name'>) => `${a.title ?? ''} ${a.department ?? ''} ${a.role ?? ''}`.toLowerCase();

/** The areas no active agent covers. */
export function teamGaps(agents: Pick<CrewAgent, 'title' | 'department' | 'role' | 'name'>[]): Area[] {
  const texts = agents.map(hay);
  return AREAS.filter((a) => !texts.some((t) => a.words.some((w) => t.includes(w))));
}

/** The brief to hand to Hale (or to read yourself) before hiring for a gap: why, what the person owns, how you will know it works. */
export function interviewBrief(area: Area, team: string[]): string {
  return [
    `HIRING BRIEF: ${area.label}`,
    '',
    `Why now: nobody on the team covers ${area.label.toLowerCase()} today. The current team is: ${team.join(', ') || 'empty'}.`,
    `What the role owns: ${area.need}`,
    'How we will know it works (fill in before interviewing): ',
    '  1. ',
    '  2. ',
    '',
    'Questions to ask:',
    `  - Tell me about a time you found something wrong in ${area.label.toLowerCase()} before anyone else did. What did you do?`,
    '  - Walk me through how you would check your own work before sending it to me.',
    '  - What would you need from me in your first week, and what would you not need?',
    '  - When you are not sure of a number or a rule, what do you do?',
    '',
    'Do not hire if: they guess at numbers, cannot say who they would check with, or cannot explain a past mistake.',
  ].join('\n');
}
