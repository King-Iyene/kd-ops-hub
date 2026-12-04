// The Work sub-tabs, shared by the shell's top bar and the Work screen.
export type WorkSub = 'board' | 'orders' | 'ideas' | 'handoffs' | 'flow' | 'replay' | 'claudecode' | 'schedules';
export const WORK_SUB_LIST: { key: WorkSub; label: string }[] = [{ key: 'board', label: 'Board' }, { key: 'orders', label: 'Orders' }, { key: 'ideas', label: 'Ideas' }, { key: 'handoffs', label: 'Hand-offs' }, { key: 'flow', label: 'Flow' }, { key: 'replay', label: 'Replay' }, { key: 'claudecode', label: 'Claude Code' }, { key: 'schedules', label: 'Schedules' }];
