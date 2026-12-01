// True while an agent is standing at the owner's office with a report ("Needs you: ..."). The hover card over an office would otherwise cover that message.
let reporting = false;
export const setAgentReporting = (v: boolean): void => { reporting = v; };
export const isAgentReporting = (): boolean => reporting;
