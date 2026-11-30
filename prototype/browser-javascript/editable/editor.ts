import { mountTryPane } from "../../../src/pane.js";
import { createJavaScriptScriptAdapter } from "../../../src/adapters/javascript-script.js";

const frame = document.querySelector<HTMLMetaElement>('meta[name="runner-frame"]');
const source = document.querySelector<HTMLTextAreaElement>("#source");
const stdin = document.querySelector<HTMLTextAreaElement>("#stdin");
const target = document.querySelector<HTMLElement>("#try-it");
if (!frame || !source || !stdin || !target) throw new Error("Missing JavaScript editor controls.");
const code = source, input = stdin;
const example = document.querySelector<HTMLSelectElement>("#example");
const examples: Record<string, { source: string; stdin: string }> = {
  greeting: {
    source: "console.log('Hello, ' + readLine());\nconsole.error('Done');",
    stdin: "élan 東京",
  },
  total: {
    source: "const numbers = readAll().trim().split(/\\s+/).map(Number);\nconsole.log('Total:', numbers.reduce((sum, value) => sum + value, 0));",
    stdin: "10 12\n20",
  },
  json: {
    source: "const people = JSON.parse(readAll());\nconsole.log(people.map(person => person.name).join(', '));\nconsole.log('People:', people.length);",
    stdin: '[{"name":"Amina"},{"name":"Noah"},{"name":"東京"}]',
  },
  error: {
    source: "const age = Number(readLine());\nif (!Number.isInteger(age) || age < 0) {\n  throw new Error('Age must be a non-negative integer.');\n}\nconsole.log('Age:', age);",
    stdin: "-1",
  },
};
example?.addEventListener("change", () => {
  const selected = examples[example.value];
  if (selected) { code.value = selected.source; input.value = selected.stdin; }
});

const unmount = mountTryPane(target, {
  adapter: createJavaScriptScriptAdapter(new URL(frame.content)), showOutput: true,
  readInput: () => ({ language: "javascript", source: code.value, stdin: input.value }),
  describeResult: result => result.exitCode === null
    ? `Run failed. ${result.diagnostics[0]?.message ?? "Runner failed"}`
    : result.exitCode === 0 ? "Run complete" : "Run failed. See diagnostics.",
  renderResult(result, element) {
    if (result.exitCode === null) {
      const diagnostic = document.createElement("p");
      diagnostic.textContent = result.diagnostics[0]?.message ?? "Runner failed";
      element.append(diagnostic);
      return;
    }
    const summary = document.createElement("p"); summary.textContent = `Exit code: ${result.exitCode}${result.truncated ? " · Output truncated" : ""}`;
    element.append(summary);
    for (const stream of ["stdout", "stderr"] as const) {
      const pre = document.createElement("pre"); pre.dataset.stream = stream; pre.textContent = result[stream]; element.append(pre);
    }
  },
});
window.addEventListener("pagehide", () => unmount(), { once: true });
