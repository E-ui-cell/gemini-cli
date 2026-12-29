/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { cp, rm } from 'node:fs/promises';

/**
 * Copy a directory tree into a self-contained destination.
 *
 * Node's synchronous cpSync can preserve a resolved absolute symlink even when
 * dereference is requested. The asynchronous cp API materializes the target,
 * which is required for bundles that may be moved to another machine.
 */
export async function copyTree(source, destination, options = {}) {
  // Replace stale output as well as links left by an earlier bundle build.
  // Otherwise cp can resolve both sides to the same host file and fail, or
  // retain a link that points back to the build checkout.
  await rm(destination, { recursive: true, force: true });
  await cp(source, destination, {
    ...options,
    recursive: true,
    dereference: true,
  });
}
