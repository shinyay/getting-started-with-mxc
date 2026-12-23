// The workload of lab L200-04. The lab's programs run it inside the container with Node.js:
//   node --preserve-symlinks-main workload.cjs <mode>
// It writes with fs.writeSync, so each line leaves the process the moment it is written.
'use strict';
const { execSync } = require('node:child_process');
const fs = require('node:fs');

const say = (fd, text) => fs.writeSync(fd, `${text}\n`);
const mode = process.argv[2];

// The terminal's size as columns x rows. On Windows, Node.js did not notice a resize of the
// pseudo console (also without MXC), so the workload asks the console with `mode con`.
function terminalSize() {
  if (process.platform !== 'win32') {
    const [columns, rows] = process.stdout.getWindowSize();
    return `${columns}x${rows}`;
  }
  const text = execSync('mode con', { encoding: 'utf8' });
  return `${/Columns:\s*(\d+)/.exec(text)?.[1]}x${/Lines:\s*(\d+)/.exec(text)?.[1]}`;
}

if (mode === 'streams') {
  say(1, 'out 1');
  say(2, 'err 1');
  say(1, 'out 2');
  say(2, 'err 2');
  process.exitCode = 3;
} else if (mode === 'stdin') {
  const chunks = [];
  process.stdin.on('data', (chunk) => chunks.push(chunk));
  process.stdin.on('end', () => {
    const text = Buffer.concat(chunks).toString('utf8');
    say(1, `read ${Buffer.byteLength(text)} bytes${text ? `: ${text.trim()}` : ''}`);
  });
} else if (mode === 'slow') {
  say(1, 'first');
  setTimeout(() => say(1, 'second'), 2000);
} else if (mode === 'terminal') {
  const terminal = (stream) => (stream.isTTY ? 'a terminal' : 'not a terminal');
  if (!process.stdout.isTTY) {
    say(1, `stdin is ${terminal(process.stdin)}, stdout is not a terminal`);
  } else {
    const first = terminalSize();
    say(1, `stdin is ${terminal(process.stdin)}, stdout is a terminal, ${first}`);
    say(1, 'waiting for a resize');
    const started = Date.now();
    setInterval(() => {
      const now = terminalSize();
      if (now !== first) {
        say(1, `resized to ${now}`);
        process.exit(0);
      }
      if (Date.now() - started > 5000) {
        say(1, 'no resize came');
        process.exit(4);
      }
    }, 200);
  }
} else if (mode === 'inherit') {
  say(1, 'the workload writes this to stdout');
  say(2, 'the workload writes this to stderr');
} else if (mode === 'ticks') {
  let count = 0;
  const tick = () => say(1, `tick ${++count}`);
  tick();
  setInterval(tick, 250);
} else {
  say(2, `unknown mode ${mode}`);
  process.exitCode = 2;
}
