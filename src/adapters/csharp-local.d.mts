import type { ScriptAdapter, RunnerCapabilities } from '../../dist/src/script.js';
export declare const cSharpLocalCapabilities: RunnerCapabilities;
export interface CSharpLocalOptions { runnerPath: string }
export declare function createCSharpLocalAdapter(options: CSharpLocalOptions): ScriptAdapter;
