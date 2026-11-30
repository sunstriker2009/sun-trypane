import type { RunnerAdapter } from "./runner.js";

/** Source is one complete file. Runtime configuration belongs to the adapter. */
export interface ScriptRequest {
  readonly language: string;
  readonly source: string;
  readonly stdin?: string;
}

export interface ScriptDiagnostic {
  readonly severity: "error" | "warning" | "info";
  readonly phase: "compilation" | "execution" | "unknown";
  readonly message: string;
  /** Optional positions are one-based UTF-16 line/column locations. */
  readonly location?: { readonly line: number; readonly column: number };
}

export interface RunnerCapabilities {
  readonly kind: "script" | "compile-only" | "operation";
  readonly language: string;
  readonly runtime: string;
  readonly environment: "browser" | "local";
  readonly singleFile: boolean;
  readonly presetStdin: boolean;
  readonly api: readonly string[];
  readonly limits: readonly {
    readonly resource: "source" | "stdin" | "output" | "execution" | "request" | "memory" | "stack";
    readonly value: number;
    readonly unit: "utf8-bytes" | "utf16-code-units" | "bytes" | "milliseconds";
    readonly scope: string;
  }[];
  readonly limitations: readonly string[];
}

export type ScriptOutcome = "completed" | "script-error" | "compilation-error" |
  "timed-out" | "limit-exceeded" | "invalid-request" | "unsupported" | "runner-error";

/** Cancellation is a controller state; it does not fabricate an exit code. */
export interface ScriptResult {
  readonly outcome: ScriptOutcome;
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number | null;
  readonly truncated: boolean;
  readonly diagnostics: readonly ScriptDiagnostic[];
}

export interface ScriptAdapter extends RunnerAdapter<ScriptRequest, ScriptResult> {
  readonly capabilities: RunnerCapabilities;
}
