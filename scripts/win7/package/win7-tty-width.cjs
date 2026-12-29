// Keep the legacy Windows console away from its last cell and last row.
// That console scrolls as soon as either edge is written, while xterm defers
// the wrap until the next character. Reporting one column/row less keeps the
// application's frame from drifting by a row.

const os = require('node:os');

function adjustSize(value) {
  return typeof value === 'number' && value > 1 ? value - 1 : value;
}

function isOldConsole() {
  if (process.platform !== 'win32') return false;
  const forced = process.env.GEMINI_CLI_WIN7_CONSOLE_SHIMS;
  if (forced === '1' || process.env.GEMINI_CLI_WIN7 === '1') return true;
  if (forced === '0') return false;
  try {
    return (
      typeof os.release === 'function' &&
      Number(os.release().split('.')[0]) < 10
    );
  } catch {
    return false;
  }
}

const oldConsole = isOldConsole();

if (
  process.platform === 'win32' &&
  oldConsole &&
  process.stdout.isTTY === true &&
  process.env.GEMINI_CLI_WIN7_TTY_WIDTH !== '0'
) {
  for (const property of ['columns', 'rows']) {
    let target = process.stdout;
    let descriptor;
    while (
      target &&
      !(descriptor = Object.getOwnPropertyDescriptor(target, property))
    ) {
      target = Object.getPrototypeOf(target);
    }
    if (!descriptor) continue;

    if (descriptor.get) {
      Object.defineProperty(process.stdout, property, {
        configurable: true,
        enumerable: descriptor.enumerable,
        get() {
          return adjustSize(descriptor.get.call(this));
        },
        set: descriptor.set,
      });
    } else {
      // Node writes console dimensions as data properties. Preserve its
      // setter behavior while adjusting the value exposed to the application.
      let stored = descriptor.value;
      Object.defineProperty(process.stdout, property, {
        configurable: true,
        enumerable: descriptor.enumerable,
        get() {
          return adjustSize(stored);
        },
        set(value) {
          stored = value;
        },
      });
    }
  }
}

module.exports = { adjustSize };
