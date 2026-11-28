import { serveLocalEditor } from '../local-editor-server.mjs';

serveLocalEditor({ runnerDirectory: 'javascript', language: 'JavaScript', filename: 'main.cjs', defaultPort: 8030 });
