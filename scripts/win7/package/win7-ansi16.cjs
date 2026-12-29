// Downgrade extended ANSI colours for the legacy Windows console.
// Windows 7 conhost understands basic SGR colours but not 256-colour or
// truecolour sequences. Mintty is a real pty and must not load this shim.

const os = require('node:os');

const PALETTE = [
  [0, 0, 0],
  [128, 0, 0],
  [0, 128, 0],
  [128, 128, 0],
  [0, 0, 128],
  [128, 0, 128],
  [0, 128, 128],
  [192, 192, 192],
  [128, 128, 128],
  [255, 0, 0],
  [0, 255, 0],
  [255, 255, 0],
  [0, 0, 255],
  [255, 0, 255],
  [0, 255, 255],
  [255, 255, 255],
];
const CUBE = [0, 95, 135, 175, 215, 255];
const SGR = /\x1b\[([0-9;]*)m/g;

function nearest16(r, g, b) {
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < 16; i++) {
    const [pr, pg, pb] = PALETTE[i];
    const distance =
      (r - pr) * (r - pr) * 0.299 +
      (g - pg) * (g - pg) * 0.587 +
      (b - pb) * (b - pb) * 0.114;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  return best;
}

function indexToRgb(index) {
  if (index < 16) return PALETTE[index];
  if (index < 232) {
    const cube = index - 16;
    return [
      CUBE[Math.floor(cube / 36)],
      CUBE[Math.floor((cube % 36) / 6)],
      CUBE[cube % 6],
    ];
  }
  const gray = 8 + (index - 232) * 10;
  return [gray, gray, gray];
}

function toBasicColor(index, background) {
  if (background) return index < 8 ? 40 + index : 100 + index - 8;
  return index < 8 ? 30 + index : 90 + index - 8;
}

function convertSgr(parameters) {
  const tokens = parameters.length === 0 ? [] : parameters.split(';');
  const output = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] === '' ? '0' : tokens[i];
    if (token === '38' || token === '48') {
      const background = token === '48';
      const mode = tokens[i + 1];
      if (mode === '5' && tokens[i + 2] !== undefined) {
        const index = Number(tokens[i + 2]);
        const basic = index < 16 ? index : nearest16(...indexToRgb(index));
        output.push(String(toBasicColor(basic, background)));
        i += 2;
        continue;
      }
      if (mode === '2' && tokens[i + 4] !== undefined) {
        const rgb = [
          Number(tokens[i + 2]),
          Number(tokens[i + 3]),
          Number(tokens[i + 4]),
        ];
        output.push(
          String(toBasicColor(nearest16(rgb[0], rgb[1], rgb[2]), background)),
        );
        i += 4;
        continue;
      }
    }
    output.push(token);
  }
  return `\x1b[${output.join(';')}m`;
}

function transform(text) {
  if (text.indexOf('\x1b[') === -1) return text;
  if (text.indexOf(';5;') === -1 && text.indexOf(';2;') === -1) return text;
  return text.replace(SGR, (sequence, parameters) =>
    parameters.indexOf('38;') === -1 && parameters.indexOf('48;') === -1
      ? sequence
      : convertSgr(parameters),
  );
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
  process.env.GEMINI_CLI_WIN7_ANSI16 !== '0'
) {
  const originalWrite = process.stdout.write;
  process.stdout.write = function write(chunk, encoding, callback) {
    if (typeof encoding === 'function') {
      callback = encoding;
      encoding = undefined;
    }
    if (typeof chunk === 'string') {
      chunk = transform(chunk);
    } else if (Buffer.isBuffer(chunk) && chunk.length > 0) {
      const text = chunk.toString('utf8');
      const converted = transform(text);
      if (converted !== text) chunk = Buffer.from(converted, 'utf8');
    }
    return originalWrite.call(process.stdout, chunk, encoding, callback);
  };
}

module.exports = { convertSgr, nearest16, transform };
