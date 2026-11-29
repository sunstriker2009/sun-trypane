import { checkLocalEditor } from '../local-editor-smoke.mjs';

await checkLocalEditor({
  serve: './javascript/serve.mjs',
  sourceLabel: 'JavaScript source',
  invalidSource: 'const café = "é😀"; missing();',
  invalidToken: 'missing',
  diagnostic: /ReferenceError: missing is not defined/,
  diagnosticButton: /Line 1, column \d+ · JavaScript error/,
  loop: `const fs = require('node:fs');
console.log(fs.readFileSync(0, 'utf8'));
setInterval(() => {}, 1000);`,
  readInput: `const fs = require('node:fs');
const input = fs.readFileSync(0, 'utf8');
console.log(input.replaceAll('\\n', ' / '));
console.log('EOF');`,
});
