/* Shared mock content for every concept. Plain script: window.D */
window.D = (() => {
  const S = { idle: '#3ddc84', working: '#9b6bff', needs: '#ff8a3d', off: '#7d8590' };
  const agents = [
    { id: 'hale', name: 'Hale Stone', first: 'Hale', role: 'Chief of Staff', dept: 'Command', state: 'needs', runs: 353, time: '7 h 51 m', team: 0, model: 'Opus', effort: 'Auto', mix: [86, 14, 0],
      desk: 'Reply to Tonye John manager question', skin: '#7a4a2e', hair: '#16100c', hs: 'short', cloth: '#2b3138', bg: '#c9a35c', voice: 'Calm, dry, brief',
      spark: [3,5,4,8,6,9,12,10,14,11,9,13,16,12], say: 'King, agents cannot write the people table, so only you can set Tonye John manager to Denzel Iyene.' },
    { id: 'charles', name: 'Charles Bennett', first: 'Charles', role: 'Finance', dept: 'Finance', state: 'working', runs: 171, time: '2 h 29 m', team: 181, model: 'Opus', effort: 'High', mix: [71, 29, 0],
      desk: 'PAYE is due 10 Dec, no proven figure', skin: '#e2b996', hair: '#8c8f93', hs: 'side', cloth: '#1d2b46', bg: '#6fa89a', voice: 'Measured, exact, British',
      spark: [2,3,3,6,5,7,9,8,6,10,12,9,11,13], say: 'Cash is unproven and tight. PAYE is due 10 Dec with no proven figure.' },
    { id: 'edmund', name: 'Edmund Whitcombe', first: 'Edmund', role: 'Controller', dept: 'Finance', state: 'idle', runs: 97, time: '11 h 20 m', team: 110, model: 'Sonnet', effort: 'Medium', mix: [12, 88, 0],
      desk: 'Month-end reconciliation, queued', skin: '#efd2b8', hair: '#4a3a2c', hs: 'bald', cloth: '#5a4a38', bg: '#b88a6a', voice: 'Precise, a little pedantic',
      spark: [1,1,2,3,4,6,5,7,6,8,7,9,8,9], say: 'Reconciliation is clean except two Wise transfers that wait for you.' },
    { id: 'arthur', name: 'Arthur Hargreaves', first: 'Arthur', role: 'Engineering', dept: 'Build', state: 'working', runs: 774, time: '23 h 44 m', team: 51, model: 'Opus', effort: 'High', mix: [86, 14, 0],
      desk: 'Fix stopping Next Payment Amount going to zero', skin: '#b9825a', hair: '#2a1d14', hs: 'beard', cloth: '#31503f', bg: '#8f7bd0', voice: 'Plain, quick, uses numbers',
      spark: [6,9,12,14,10,16,18,15,20,17,22,19,24,21], say: 'Patch v3 is written. I still need the live guard before it ships.' },
    { id: 'amelia', name: 'Amelia Foster', first: 'Amelia', role: 'NDI Lead', dept: 'NDI', state: 'idle', runs: 128, time: '2 h 9 m', team: 190, model: 'Sonnet', effort: 'Auto', mix: [24, 76, 0],
      desk: 'Niger Delta Innovate partner letter, draft ready', skin: '#8a5a3a', hair: '#1a1210', hs: 'curl', cloth: '#b4872e', bg: '#d9a35a', voice: 'Warm, direct',
      spark: [2,2,4,3,5,4,6,5,7,6,5,7,8,6], say: 'The partner letter is drafted. It needs your signature line.' },
    { id: 'charlotte', name: 'Charlotte Reeves', first: 'Charlotte', role: 'Marketing', dept: 'Growth', state: 'working', runs: 88, time: '2 h 23 m', team: 102, model: 'Sonnet', effort: 'Medium', mix: [30, 70, 0],
      desk: 'December email sequence, subject lines', skin: '#f0cfb4', hair: '#a8481f', hs: 'long', cloth: '#2f6f73', bg: '#c4786a', voice: 'Bright, concise',
      spark: [1,2,2,4,3,5,4,6,5,5,7,6,8,7], say: 'Three subject lines are ready. The second one tested best.' },
    { id: 'henry', name: 'Henry Ashford', first: 'Henry', role: 'Operations', dept: 'Ops', state: 'idle', runs: 57, time: '57 min', team: 64, model: 'Sonnet', effort: 'Low', mix: [8, 92, 0],
      desk: 'Vendor renewals calendar', skin: '#d4a77c', hair: '#3a2c20', hs: 'short', cloth: '#8a4a2a', bg: '#7f98a8', voice: 'Steady, practical',
      spark: [1,1,2,2,3,2,4,3,3,4,5,4,5,4], say: 'Two vendor renewals fall next week. Nothing urgent.' },
    { id: 'margaret', name: 'Margaret Doyle', first: 'Margaret', role: 'People', dept: 'People', state: 'off', runs: 14, time: '16 min', team: 15, model: 'Sonnet', effort: 'Low', mix: [0, 100, 0],
      desk: 'Offline until Monday', skin: '#eac9b0', hair: '#b7b9bd', hs: 'bob', cloth: '#6a3d5c', bg: '#9a8cb0', voice: 'Gentle, careful',
      spark: [0,1,0,2,1,0,1,3,0,1,0,2,1,0], say: 'I am offline. Leave a note and I will pick it up.' },
  ];
  const decisions = [
    { id: 'd1', from: 'hale', kind: 'Question for you', wait: 'Waiting for your answer', age: '2 h', title: 'Set Tonye John manager to Denzel Iyene',
      body: 'Agents cannot write the people table, so only you can. Also set King Test Pls Dont Delete inactive. Reply done and I will verify.', opts: ['Yes', 'No', 'Not now', 'Tell me more'] },
    { id: 'd2', from: 'charles', kind: 'Approval', wait: 'Money moves', age: '5 h', title: 'Pay Krizza Mae Alim: November invoice, 98 hours',
      body: 'Invoice checked against the hours log. Wise account differs from last month. Approve or ask Edmund to verify first.', opts: ['Approve', 'Hold', 'Ask Edmund'] },
    { id: 'd3', from: 'arthur', kind: 'Pick one', wait: 'Blocked on you', age: '17 h', title: 'Ship patch v3 now, or wait for the live guard?',
      body: 'Shipping now fixes 31 accounts today. Waiting costs a day but removes the zero-balance risk.', opts: ['Ship now', 'Wait for guard'] },
    { id: 'd4', from: 'amelia', kind: 'Signature', wait: 'Draft ready', age: '1 d', title: 'NDI partner letter: approve the closing paragraph',
      body: 'Draft is in Drive. One paragraph changes the funding promise.', opts: ['Approve', 'Edit'] },
  ];
  const brief = {
    by: 'hale', title: 'Hale’s daily brief', when: 'Good evening · Thursday 3 December',
    lines: ['Cash is unproven and tight. PAYE is due 10 Dec with no proven figure.', 'Arthur has the Next Payment Amount patch ready; one guard is missing.', 'Two Wise transfers wait for you. Margaret is offline until Monday.', 'Charlotte’s December sequence is on track; Amelia’s partner letter needs your signature.']
  };
  const lights = [
    { k: 'Computer', v: 'Connected', c: 'green' }, { k: 'Claude', v: 'A task failed', c: 'amber' }, { k: 'Queue', v: 'Empty', c: 'green' },
    { k: 'Timers', v: 'Not known', c: 'grey' }, { k: 'Access asks', v: '1 waiting for you', c: 'amber' }
  ];
  const board = {
    'Needs you': [
      { t: 'Tuck’s patch v3 and replay still missing; live guard not in', who: 'arthur', age: '3 d', runs: 3, tag: 'Claude Code list' },
      { t: 'Reborn EV reminder fix: save handoffs stalled, waiting for you', who: 'arthur', age: '2 d', runs: 3 },
      { t: 'Fix stopping Next Payment Amount going to zero while a balance remains', who: 'arthur', age: '17 h', runs: 1, tag: 'Claude Code list' },
      { t: 'Search for every reader of the form’s Terms Agreed field', who: 'arthur', age: '17 h', runs: 4, tag: 'Claude Code list' },
    ],
    'In progress': [
      { t: 'December email sequence, subject lines', who: 'charlotte', age: '40 min', runs: 2 },
      { t: 'PAYE figure for 10 Dec payment', who: 'charles', age: '1 h', runs: 5 },
    ],
    'Waiting on a reply': [
      { t: 'Alejandro Ortiz’s promised $1,000 payment due Dec 1 is being checked', who: 'charles', age: '6 d', runs: 1, tag: '5 d waiting' },
      { t: 'Aurex to confirm which of two near-identical form boxes to remove', who: 'hale', age: '18 h', runs: 4 },
    ],
    'Queued': [
      { t: 'Vendor renewals calendar for next week', who: 'henry', age: 'next', runs: 0 },
      { t: 'Month-end reconciliation', who: 'edmund', age: 'next', runs: 0 },
    ],
    'Scheduled': [
      { t: 'Phone update scenario hasn’t written any numbers yet, so no guard', who: 'arthur', age: 'Thu 10:00', runs: 3 },
      { t: 'Reborn December cohort kickoff day and time still unconfirmed', who: 'amelia', age: 'Thu 10:00', runs: 3 },
      { t: 'Dec C2 Reborn kickoff date: waiting on Adeyemi’s sign-off', who: 'amelia', age: 'Thu 10:00', runs: 3 },
    ],
    'Done': [
      { t: 'Friday Circle check-in post is switched off, waiting on Roberto’s message', who: 'hale', age: '3 min', runs: 1 },
      { t: 'Per-call attendance tags for Catalyst calls', who: 'charlotte', age: '15 min', runs: 3 },
      { t: 'Malik’s two invoices and their changed bank account details', who: 'charles', age: '16 min', runs: 2 },
    ],
  };
  const orders = [
    { t: 'Draft the December investor note', who: 'hale', due: 'Fri', st: 'Open' }, { t: 'Reconcile Wise against Zoho', who: 'edmund', due: 'Mon', st: 'Open' },
    { t: 'Ship the zero-balance guard', who: 'arthur', due: 'Wed', st: 'Blocked' }, { t: 'Renew Zoom and Fathom plans', who: 'henry', due: 'Mon', st: 'Open' },
  ];
  const ideas = [
    { t: 'Let agents propose meetings only when two of them disagree', by: 'King', age: '2 d', votes: 4 },
    { t: 'A weekly page: what each agent changed their mind about', by: 'Hale', age: '3 d', votes: 6 },
    { t: 'Show cost per decision, not per run', by: 'Charles', age: '5 d', votes: 3 },
  ];
  const handoffs = [
    ['arthur', 'hale', 'Patch v3 is written; needs your call on the guard', '4 min'], ['charles', 'edmund', 'Check Wise account change before paying Krizza', '22 min'],
    ['amelia', 'hale', 'Partner letter drafted, signature line open', '27 min'], ['charlotte', 'amelia', 'Subject lines for the Reborn sequence', '57 min'],
    ['henry', 'charles', 'Vendor renewals total for next week', '1 h'], ['hale', 'margaret', 'Note left for Monday: contractor onboarding', '2 h'],
  ];
  const flow = ['You asked', 'Hale split it', 'Charles checked cash', 'Edmund verified', 'Arthur built the fix', 'You approve'];
  const schedules = [
    ['agent dispatch', 'Every minute', 'just now', 'ok'], ['agent monitor', 'Every minute', 'just now', 'ok'], ['agent summaries', 'Every 10 minutes', '5 min ago', 'ok'],
    ['crew event scan', 'Every 5 minutes', '5 min ago', 'failed'], ['crew reminders', 'Every 30 minutes', '15 min ago', 'ok'], ['crew ops followup', '*/10 * * * 1-5', '5 min ago', 'ok'],
    ['awol-daily-scan', 'Daily 08:00 UTC', '19 h ago', 'ok'], ['campaign-scheduler-tick', 'Every 5 minutes', '5 min ago', 'ok'],
  ];
  const meetings = [
    { t: 'Cash week: PAYE and payroll', when: 'Today 16:00', who: ['hale', 'charles', 'edmund'], live: true }, { t: 'Patch v3 go / no-go', when: 'Today 17:30', who: ['arthur', 'hale'], live: false },
    { t: 'Reborn December kickoff', when: 'Fri 10:00', who: ['amelia', 'charlotte', 'henry'], live: false }, { t: 'People: contractor onboarding', when: 'Mon 09:30', who: ['margaret', 'hale'], live: false },
  ];
  const memory = {
    brain: ['Fathom dates are UTC, so a call dated late evening can land on the next day', 'A same-day call with a promise in it is Open until the recording confirms it', 'Re-check “not posted yet” lines 22 minutes after the 11:45 check', 'Oliver drafts before calling; King wants plain yes or no questions'],
    full: { hale: 99, charles: 97, edmund: 90, arthur: 100, amelia: 98, charlotte: 96, henry: 65, margaret: 12 },
    check: [['Stale', 'Margaret’s notes are 12% full and last written 30 Nov'], ['Conflict', 'Two lessons disagree about when the daily brief is due'], ['Fits', '22 lessons learned today fit the rules']],
    review: ['22 agents learned something today', '29 notes are over 90% full', '7,703 older lessons are in the archive, no longer read'],
  };
  const usage = { days: [14,18,22,19,25,31,28,34,30,38,35,41,37,44], cost: '$536', runs: 1698, hours: '38 h', waste: [['Chats Hale reopens each morning', '41 runs'], ['Edmund re-reading the same sheet', '29 runs'], ['Duplicate Fathom pulls', '17 runs']] };
  const gaps = [{ t: 'Customer support', why: '14 requests a week land on Hale and Henry', fill: 'Brief ready' }, { t: 'Legal and contracts', why: '3 contracts waited more than a week', fill: 'Brief ready' }];
  const voices = [{ id: 'hale', v: 'Calm, dry, brief', sample: 'Two things need you. Neither is urgent.' }, { id: 'charles', v: 'Measured, exact, British', sample: 'The figure is unproven. I would not pay yet.' }, { id: 'arthur', v: 'Plain, quick, uses numbers', sample: 'Thirty-one accounts. One guard. One day.' }];
  const rooms = ['Open office', 'Agents room', 'Boardroom', 'Kitchen', 'Lounge'];
  const nav = ['Today', 'Decisions', 'Work', 'Agents', 'Meetings', 'Memory', 'Settings'];
  const worksub = ['Board', 'Orders', 'Ideas', 'Hand-offs', 'Flow', 'Replay', 'Claude Code', 'Schedules'];
  const by = Object.fromEntries(agents.map(a => [a.id, a]));
  return { S, agents, by, decisions, brief, lights, board, orders, ideas, handoffs, flow, schedules, meetings, memory, usage, gaps, voices, rooms, nav, worksub };
})();
