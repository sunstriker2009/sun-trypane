import type { ScriptAdapter, RunnerCapabilities } from '../../dist/src/script.js';
export declare const goLocalCapabilities: RunnerCapabilities;
export interface GoLocalOptions { runnerPath: string }
export declare function createGoLocalAdapter(options: GoLocalOptions): ScriptAdapter;
