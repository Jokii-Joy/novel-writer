// Shared location resolution for everything the host persists.
//
// R247: `library.js`, `secrets.js` and `moyu.js` each re-derived the data root
// from `DSH_HOME`, so the `options.dataDir` seam declared in `index.js` could
// never take effect (and the selftest reported it as OK anyway). Keeping one
// resolver here lets `apply()` point every consumer — settings, secrets,
// client state, LAN sync, pending moyu drafts — at the configured directory.

import os from 'node:os';
import path from 'node:path';

/** When set (absolute path), overrides `<DSH_HOME>/novel-writer`. */
let overrideDir = null;

/**
 * Point every `dataRoot()` consumer at `dir`. Pass `null` / `''` to restore the
 * default resolution (`$DSH_HOME/novel-writer`, i.e. `~/.dsh/novel-writer`).
 */
export function setDataRoot(dir) {
  overrideDir = dir ? path.resolve(String(dir)) : null;
}

/** Root data directory for the plugin. */
export function dataRoot() {
  if (overrideDir) return overrideDir;
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(home, 'novel-writer');
}
