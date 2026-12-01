import type { ScriptAdapter, RunnerCapabilities } from '../../dist/src/script.js';
export declare const pythonLocalCapabilities: RunnerCapabilities;
export interface PythonLocalOptions { runnerPath: string }
export declare function createPythonLocalAdapter(options: PythonLocalOptions): ScriptAdapter;
