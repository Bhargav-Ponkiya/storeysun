// Starts the page and the API together. Ctrl+C stops both.
// Workers AI has no local version, so with --local the search uses the plain word reader.
import { spawn } from 'node:child_process';

const run = (command) => spawn(command, { shell: true, stdio: 'inherit' });
const all = [run('npx wrangler dev --local --port 8790'), run('npx vite --port 5180')];
process.on('SIGINT', () => all.forEach((p) => p.kill()));
