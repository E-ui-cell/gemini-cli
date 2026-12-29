// Deletes the launcher's probe after the mintty child has started Node.
const fs = require('node:fs');

const probePath = process.env.GEMINI_CLI_WIN7_PROBE;
if (probePath) {
  try {
    fs.unlinkSync(probePath);
  } catch {
    // Missing or already removed is fine.
  }
}
