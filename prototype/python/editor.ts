import { mountLocalEditor } from "../local-editor.js";
import type { CompilerLocation } from "../local-editor.js";

function pythonLocations(stderr: string, source: string): CompilerLocation[] {
  const lines = source.split("\n");
  const found = new Map<number, CompilerLocation>();
  for (const match of stderr.matchAll(/File "\/work\/main\.py", line (\d+)/g)) {
    const line = Number(match[1]);
    // Traceback headers identify lines. Avoid inventing UTF-16 columns from visual carets.
    if (lines[line - 1] !== undefined) found.set(line, { line, column: 1, label: `Line ${line} · Python error` });
  }
  return [...found.values()];
}
mountLocalEditor(pythonLocations);
