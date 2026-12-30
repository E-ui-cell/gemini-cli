#!/usr/bin/env bash
# Build an experimental, self-contained Gemini CLI package for Windows 7 SP1 x64.
# Run on a development machine; the target machine does not need npm or Node
# installed separately because the runtime is included in the package.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT_DIR="$ROOT/.artifacts"
CACHE_DIR="$OUT_DIR/win7-downloads"
PKG_DIR="$OUT_DIR/gemini-cli-win7-x64"
ZIP_PATH="$OUT_DIR/gemini-cli-win7-x64.zip"
BUILD=1
MAKE_ZIP=1

NODE_TAG="v22.24.0"
NODE_ARCHIVE="node-v22.24.0-win-x64.7z"
NODE_SHA256="fa6cba917363d52eb8cab37ac779c0c232817cb014ecb683849a2e1eb93a1f4a"
GIT_TAG="v2.46.2.windows.1"
GIT_ARCHIVE="PortableGit-2.46.2-64-bit.7z.exe"
GIT_SHA256="58ae5c1a27d3f9ce8518c1a187860973cfa4dd604f518350e84f7baf418fc9fa"
RG_VERSION="14.1.0"
RG_ARCHIVE="ripgrep-${RG_VERSION}-x86_64-pc-windows-msvc.zip"
RG_SHA256="fe4f75edfaa50f0d4fecbf47696b7629f3449c9c2c5a4da828753139e5a2e203"

usage() {
  sed -n '2,8p' "${BASH_SOURCE[0]}"
  echo "Usage: $0 [--out <dir>] [--skip-build] [--skip-zip]"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --out)
      [[ $# -ge 2 ]] || { echo "--out requires a directory" >&2; exit 2; }
      OUT_DIR="$2"
      CACHE_DIR="$OUT_DIR/win7-downloads"
      PKG_DIR="$OUT_DIR/gemini-cli-win7-x64"
      ZIP_PATH="$OUT_DIR/gemini-cli-win7-x64.zip"
      shift 2
      ;;
    --skip-build) BUILD=0; shift ;;
    --skip-zip) MAKE_ZIP=0; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

require() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Missing required build tool: $1" >&2
    exit 1
  }
}
require node
require npm
require curl
require sha256sum

# Prefer a system 7-Zip, but allow the repository's npm-provided binary when
# the build machine does not have 7z installed.
if command -v 7z >/dev/null 2>&1; then
  SEVEN_ZIP=(7z)
elif [[ -f "$ROOT/node_modules/7zip-bin/index.js" ]]; then
  SEVEN_ZIP_PATH="$(cd "$ROOT" && node -e 'process.stdout.write(require("7zip-bin").path7za)')"
  if [[ ! -f "$SEVEN_ZIP_PATH" ]]; then
    echo "The npm 7zip-bin package did not provide a binary for this platform" >&2
    exit 1
  fi
  SEVEN_ZIP=("$SEVEN_ZIP_PATH")
else
  echo "Missing required build tool: 7z (install 7-Zip or run npm ci to install 7zip-bin)" >&2
  exit 1
fi

fetch() {
  local url="$1" dest="$2" want="$3" got
  if [[ ! -f "$dest" ]]; then
    echo "Downloading $(basename "$dest")"
    curl -fsSL --retry 3 -o "$dest" "$url"
  fi
  got="$(sha256sum "$dest" | cut -d' ' -f1)"
  if [[ "$got" != "$want" ]]; then
    echo "SHA-256 mismatch for $(basename "$dest"): $got != $want" >&2
    exit 1
  fi
}

mkdir -p "$CACHE_DIR"
fetch "https://github.com/DeftKing/nodejs-win7/releases/download/${NODE_TAG}/${NODE_ARCHIVE}" \
  "$CACHE_DIR/$NODE_ARCHIVE" "$NODE_SHA256"
fetch "https://github.com/git-for-windows/git/releases/download/${GIT_TAG}/${GIT_ARCHIVE}" \
  "$CACHE_DIR/$GIT_ARCHIVE" "$GIT_SHA256"
fetch "https://github.com/BurntSushi/ripgrep/releases/download/${RG_VERSION}/${RG_ARCHIVE}" \
  "$CACHE_DIR/$RG_ARCHIVE" "$RG_SHA256"

if [[ "$BUILD" == 1 ]]; then
  echo "Installing development dependencies and building the CLI bundle"
  (cd "$ROOT" && npm ci --ignore-scripts --no-audit --no-fund && npm run bundle)
fi
if [[ ! -f "$ROOT/bundle/gemini.js" ]]; then
  echo "Missing $ROOT/bundle/gemini.js; run npm run bundle or use --skip-build correctly" >&2
  exit 1
fi
if find "$ROOT/bundle" -type l -print -quit | grep -q .; then
  echo "Refusing to ship a bundle containing symbolic links" >&2
  exit 1
fi

rm -rf "$PKG_DIR"
mkdir -p "$PKG_DIR/node" "$PKG_DIR/git" "$PKG_DIR/agent/bin" "$PKG_DIR/agent/.gemini" "$PKG_DIR/gemini"
cp -R "$ROOT/bundle/." "$PKG_DIR/gemini/bundle/"
# Native modules are deliberately not shipped. The compatibility path uses
# child_process and encrypted file credential storage instead.
rm -rf "$PKG_DIR/gemini/bundle/native_modules"
if find "$PKG_DIR/gemini/bundle" -name '*.node' -print -quit | grep -q .; then
  echo "Refusing to ship a native .node module in the Windows 7 package" >&2
  exit 1
fi

unpack="$(mktemp -d)"
trap 'rm -rf "$unpack"' EXIT

"${SEVEN_ZIP[@]}" x -y -o"$unpack/node" "$CACHE_DIR/$NODE_ARCHIVE" >/dev/null
node_exe="$(find "$unpack/node" -type f -name node.exe | head -1)"
if [[ -z "$node_exe" ]]; then
  echo "The Node archive did not contain node.exe" >&2
  exit 1
fi
cp -R "$(dirname "$node_exe")/." "$PKG_DIR/node/"

"${SEVEN_ZIP[@]}" x -y -o"$PKG_DIR/git" "$CACHE_DIR/$GIT_ARCHIVE" >/dev/null
for file in usr/bin/bash.exe usr/bin/mintty.exe usr/bin/stty.exe cmd/git.exe; do
  if [[ ! -f "$PKG_DIR/git/$file" ]]; then
    echo "PortableGit extraction is missing $file" >&2
    exit 1
  fi
done

"${SEVEN_ZIP[@]}" x -y -o"$unpack/rg" "$CACHE_DIR/$RG_ARCHIVE" >/dev/null
rg_exe="$(find "$unpack/rg" -type f -name rg.exe | head -1)"
if [[ -z "$rg_exe" ]]; then
  echo "The ripgrep archive did not contain rg.exe" >&2
  exit 1
fi
cp "$rg_exe" "$PKG_DIR/agent/bin/rg.exe"
mkdir -p "$PKG_DIR/gemini/bundle/vendor/ripgrep"
cp "$rg_exe" "$PKG_DIR/gemini/bundle/vendor/ripgrep/rg-win32-x64.exe"

# Keep a minimal package.json so version/update code can locate the package
# without requiring npm or the source workspace on the target machine.
node -e '
  const fs = require("node:fs");
  const source = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  const target = {
    name: source.name,
    version: source.version,
    private: true,
    type: "module",
  };
  fs.writeFileSync(process.argv[2], JSON.stringify(target, null, 2) + "\n");
' "$ROOT/package.json" "$PKG_DIR/package.json"

cp "$ROOT/scripts/win7/package/"* "$PKG_DIR/"
cat >"$PKG_DIR/agent/.gemini/settings.json" <<'EOF'
{
  "general": {
    "enableAutoUpdate": false,
    "enableAutoUpdateNotification": false
  },
  "tools": {
    "sandbox": false,
    "shell": {
      "enableInteractiveShell": false
    }
  },
  "security": {
    "toolSandboxing": false
  },
  "ui": {
    "useAlternateBuffer": false,
    "terminalBuffer": false
  }
}
EOF

cat >"$PKG_DIR/SOURCES.txt" <<EOF
Gemini CLI Windows 7 experimental package
Node.js: DeftKing/nodejs-win7 ${NODE_TAG} (${NODE_ARCHIVE})
  https://github.com/DeftKing/nodejs-win7/releases/download/${NODE_TAG}/${NODE_ARCHIVE}
  sha256 ${NODE_SHA256}
  license: https://github.com/DeftKing/nodejs-win7/blob/main/node-22.24.0/LICENSE.txt
  license sha256 c738ae413cf561f174e34f6961f8ca458aae2369a73640dda6234c629b98bcc4
PortableGit: ${GIT_TAG} (${GIT_ARCHIVE})
  https://github.com/git-for-windows/git/releases/download/${GIT_TAG}/${GIT_ARCHIVE}
  sha256 ${GIT_SHA256}
ripgrep: ${RG_VERSION} (${RG_ARCHIVE})
  https://github.com/BurntSushi/ripgrep/releases/download/${RG_VERSION}/${RG_ARCHIVE}
  sha256 ${RG_SHA256}
Terminal compatibility approach adapted from misakano7545/pi-win7 (MIT).
  license: https://github.com/misakano7545/pi-win7/blob/main/LICENSE
  license sha256 0567286d50b2c4b4afae9b98caa0824e38e68ea3bb9382782232e0af372cd1ef
The Node runtime is a community build; its license is included as NODE-LICENSE.txt.
EOF

(
  cd "$PKG_DIR"
  sha256sum \
    NODE-LICENSE.txt \
    PI-WIN7-LICENSE.txt \
    node/node.exe \
    git/cmd/git.exe \
    git/usr/bin/bash.exe \
    git/usr/bin/mintty.exe \
    git/usr/bin/stty.exe \
    agent/bin/rg.exe \
    gemini/bundle/vendor/ripgrep/rg-win32-x64.exe \
    gemini.bat \
    verify.ps1 \
    win7-ansi16.cjs \
    win7-mintty-launch.cjs \
    win7-mintty-probe.cjs \
    win7-mintty-tty.cjs \
    win7-tty-width.cjs
) >"$PKG_DIR/CHECKSUMS.txt"

if [[ "$MAKE_ZIP" == 1 ]]; then
  rm -f "$ZIP_PATH"
  (cd "$OUT_DIR" && "${SEVEN_ZIP[@]}" a -tzip "$ZIP_PATH" "$(basename "$PKG_DIR")" >/dev/null)
fi

echo "Windows 7 package created at $PKG_DIR"
if [[ "$MAKE_ZIP" == 1 ]]; then
  echo "Zip archive created at $ZIP_PATH"
fi
echo "Test verify.ps1 and the interactive TUI on real Windows 7 hardware."
