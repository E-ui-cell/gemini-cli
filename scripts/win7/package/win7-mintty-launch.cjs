// Starts the interactive CLI in mintty and verifies that its child really ran.
// mintty returns immediately and can exit successfully without starting Node,
// so a probe file is used instead of trusting mintty's exit status.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const cliPath = process.argv[2];
if (!cliPath) {
  console.error('[mintty] missing the Gemini CLI bundle path');
  process.exit(2);
}

const cliArgs = process.argv.slice(3);
let probeDir;
let probePath;
const probeShim = path.join(__dirname, 'win7-mintty-probe.cjs');
const ttyShim = path.join(__dirname, 'win7-mintty-tty.cjs');
const minttyPath = path.join(__dirname, 'git', 'usr', 'bin', 'mintty.exe');
const START_TIMEOUT_MS = 8000;

function cleanupProbe() {
  if (probePath) {
    try {
      fs.unlinkSync(probePath);
    } catch {
      // The child may already have removed it.
    }
  }
  if (probeDir) {
    try {
      fs.rmdirSync(probeDir);
    } catch {
      // The directory may not be empty if cleanup raced with the child.
    }
  }
}

try {
  // A private directory avoids following a pre-created symlink at a
  // predictable temporary path on a shared machine.
  probeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gemini-cli-win7-mintty-'));
  probePath = path.join(probeDir, 'started');
  fs.writeFileSync(probePath, 'probe\n', { flag: 'wx' });
} catch {
  cleanupProbe();
  // Without a probe, the batch launcher cannot distinguish a successful start
  // from a mintty failure. Return nonzero so gemini.bat uses the console.
  console.error(
    '[mintty] unable to create startup probe; console fallback required',
  );
  process.exit(1);
}

const child = spawn(
  minttyPath,
  [
    '-s',
    '120,34',
    process.execPath,
    '--require',
    probeShim,
    '--require',
    ttyShim,
    cliPath,
    ...cliArgs,
  ],
  {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
    env: {
      ...process.env,
      GEMINI_CLI_WIN7: '1',
      GEMINI_PTY_INFO: 'child_process',
      GEMINI_FORCE_FILE_STORAGE: 'true',
      GEMINI_CLI_WIN7_PROBE: probePath,
    },
  },
);
child.on('error', () => {});
child.unref();

function finish(status) {
  cleanupProbe();
  process.exit(status);
}

const deadline = Date.now() + START_TIMEOUT_MS;
function waitForStart() {
  if (!fs.existsSync(probePath)) finish(0);
  if (Date.now() >= deadline) finish(1);
  setTimeout(waitForStart, 100);
}
waitForStart();
