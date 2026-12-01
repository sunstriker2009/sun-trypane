import { serveLocalEditor } from '../local-editor-server.mjs';

serveLocalEditor({ runnerDirectory: 'python', language: 'Python', filename: 'main.py', defaultPort: 8040 });
