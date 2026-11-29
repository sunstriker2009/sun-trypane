import { mountLocalEditor } from "../local-editor.js";
import type { CompilerLocation } from "../local-editor.js";

function javascriptLocations(stderr: string, source: string): CompilerLocation[] {
  const lines = source.split("\n");
  const found = new Map<number, CompilerLocation>();
  // Only positions in the submitted file; ignore Node internals and dependencies.
  for (const text of stderr.split(/\r?\n/)) {
    const match = /(?:^|[ (])\/work\/main\.cjs:(\d+)(?::(\d+))?(?:\)|$)/.exec(text);
    if (!match) continue;
    const line = Number(match[1]);
    // Node's syntax header has no column. Jump to the line start in that case.
    const column = match[2] ? Number(match[2]) : 1;
    if (!lines[line - 1] || column > lines[line - 1].length + 1) continue;
    const label = match[2] ? `Line ${line}, column ${column} · JavaScript error` : `Line ${line} · JavaScript error`;
    if (match[2] || !found.has(line)) found.set(line, { line, column, label });
  }
  return [...found.values()];
}

mountLocalEditor(javascriptLocations);
