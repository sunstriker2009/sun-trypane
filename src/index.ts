export { RunController } from './runner.js';
export type { RunContext, RunOutput, RunnerAdapter, RunState } from './runner.js';
export type { ScriptRequest, ScriptResult, ScriptOutcome, ScriptDiagnostic, ScriptAdapter, RunnerCapabilities } from './script.js';

export { createTextOperationRunner } from './adapters/text-operation.js';
export type { TextOperationInput, TextOperationResult } from './adapters/text-operation.js';
