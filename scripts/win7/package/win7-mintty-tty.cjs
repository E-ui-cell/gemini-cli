// Windows 7 mintty compatibility for native Windows Node.js.
//
// Terminal compatibility approach adapted from misakano7545/pi-win7 (MIT).
// Native Windows Node sees an MSYS mintty pty as named pipes. Present it as a
// TTY, obtain its size through MSYS stty, and put it in raw mode so interactive
// key input and mouse reports reach the application.

const { spawn, spawnSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

const STTY = path.join(__dirname, 'git', 'usr', 'bin', 'stty.exe');
// MSYS programs can write stack dumps in cwd when the pty closes during a poll.
const STTY_CWD = os.tmpdir();
const RESIZE_POLL_MS = 1000;

function parseSize(text) {
  const match = /^\s*(\d+)\s+(\d+)\s*$/.exec(String(text ?? ''));
  if (!match) return undefined;
  const rows = Number(match[1]);
  const columns = Number(match[2]);
  return rows > 0 && columns > 0 ? { columns, rows } : undefined;
}

function readSizeSync() {
  try {
    const result = spawnSync(STTY, ['size'], {
      stdio: ['inherit', 'pipe', 'ignore'],
      windowsHide: true,
      cwd: STTY_CWD,
      timeout: 2000,
    });
    return result.status === 0
      ? parseSize(result.stdout?.toString())
      : undefined;
  } catch {
    return undefined;
  }
}

function setPtyRaw(enabled) {
  try {
    spawnSync(STTY, enabled ? ['raw', '-echo'] : ['sane'], {
      stdio: ['inherit', 'ignore', 'ignore'],
      windowsHide: true,
      cwd: STTY_CWD,
      timeout: 2000,
    });
  } catch {
    // Best effort: without stty the application can still start with line
    // buffering, although some interactive keys will not work.
  }
}

function define(object, property, value) {
  try {
    Object.defineProperty(object, property, {
      value,
      configurable: true,
      writable: true,
    });
  } catch {
    // Keep the COLUMNS/LINES fallback if a future Node makes a property
    // non-configurable.
  }
}

if (
  process.platform === 'win32' &&
  process.stdout.isTTY !== true &&
  process.env.TERM_PROGRAM === 'mintty'
) {
  let size = readSizeSync() ?? {
    columns: Number(process.env.COLUMNS) > 0 ? Number(process.env.COLUMNS) : 80,
    rows: Number(process.env.LINES) > 0 ? Number(process.env.LINES) : 24,
  };

  define(process.stdout, 'isTTY', true);
  define(process.stdin, 'isTTY', true);
  define(process.stderr, 'isTTY', true);
  define(process.stdout, 'columns', size.columns);
  define(process.stdout, 'rows', size.rows);
  define(process.stdin, 'isRaw', false);
  define(process.stdin, 'setRawMode', (enabled) => {
    setPtyRaw(Boolean(enabled));
    process.stdin.isRaw = Boolean(enabled);
  });

  if (!process.env.TERM) process.env.TERM = 'xterm-256color';
  // Raw mode must be active before the first key or mouse report arrives.
  setPtyRaw(true);
  process.stdin.isRaw = true;

  function pollSize() {
    const child = spawn(STTY, ['size'], {
      stdio: ['inherit', 'pipe', 'ignore'],
      windowsHide: true,
      cwd: STTY_CWD,
    });
    let output = '';
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk) => {
      output += chunk;
    });
    child.on('error', () => {});
    child.on('close', () => {
      const current = parseSize(output);
      if (
        !current ||
        (current.columns === size.columns && current.rows === size.rows)
      ) {
        return;
      }
      size = current;
      define(process.stdout, 'columns', current.columns);
      define(process.stdout, 'rows', current.rows);
      process.stdout.emit('resize');
    });
  }

  // The resize poll must not keep Node alive on its own.
  setInterval(pollSize, RESIZE_POLL_MS).unref();
}

module.exports = { parseSize };
