/**
 * @local/novel-writer — Host half.
 *
 * Registers the HTTP routes the browser half talks to. Every Harness service is
 * optional: if this plugin is mounted in a profile without an LLM or without the
 * web server, the plugin still mounts and reports the missing capability through
 * its own self-test instead of crashing the host.
 *
 * IMPORTANT — why `ctx.inject` and not `ctx.get('webServer')` at mount time:
 * the web carrier (`webServer`) is provided by the `web-runtime` row, which the
 * Loader mounts *after* the ordinary plugin rows. A mount-time read therefore
 * returns `undefined` and the plugin silently registers no routes at all — the
 * browser then sees `404` on GET and `405` on POST (the shell's default handler
 * only admits GET/HEAD) for every method including ping. Injecting the service
 * defers registration to the moment `webServer` really exists, and re-runs it if
 * the carrier is ever replaced. Verified against a live `dsh web` process.
 */
import { registerRoutes } from './lib/routes.js';
import { setDataRoot } from './lib/paths.js';
import * as lanServer from './lib/lansync-server.js';

export const name = 'novel-writer';
// Kept in step with package.json by hand: `ping` reports this, and a stale value
// makes it impossible to tell which build the running host actually loaded.
export const version = '1.10.0';

/** Diagnostic surface read by `selftest` so a broken mount is visible. */
const state = { registered: false, error: null, mountedAt: 0 };

export function apply(ctx, config) {
  // `dataDir` — absolute directory for the plugin's own data files (settings,
  // secrets, client state, LAN sync). Empty/omitted = `<DSH_HOME>/novel-writer`.
  // `maxImportBytes` — largest decoded manuscript file `import.parse` accepts
  // (the HTTP body itself stays capped at MAX_BODY_BYTES).
  const options = { dataDir: undefined, maxImportBytes: 64 * 1024 * 1024, ...(config || {}) };

  // R247: actually honour `dataDir` — every host module resolves its paths
  // through `lib/paths.js`, so one call covers settings, secrets and mirrors.
  setDataRoot(options.dataDir && String(options.dataDir).trim() ? options.dataDir : null);

  // `webServer` is a hard-ish dependency: available on a web host, absent in CLI
  // one-shot runs. `ctx.inject` keeps the plugin mounted in both cases.
  ctx.inject(['webServer'], (hostCtx) => {
    hostCtx.effect(() => {
      let dispose = () => {};
      let mounted = false;
      try {
        dispose = registerRoutes(hostCtx, { options, state }) || (() => {});
        mounted = true;
      } catch (error) {
        // A route conflict (another plugin already owns the prefix) must not take
        // the whole Harness down with it.
        state.registered = false;
        state.error = error && error.message ? error.message : String(error);
        console.error('[novel-writer] failed to register routes:', error);
        dispose = () => {};
      }
      state.mountedAt = Date.now();

      // Phone access must work the moment DSH is open — the user should not have
      // to visit a settings page first. The LAN listener is independent of the
      // loopback-only DSH web server; failure (port busy, no network) only
      // disables phone sync and never blocks the desktop plugin.
      if (mounted) {
        lanServer.start({ ctx: hostCtx }).catch((error) => {
          console.error('[novel-writer] LAN listener did not start:', error && error.message ? error.message : error);
        });
      }

      return () => {
        state.registered = false;
        try {
          lanServer.stop();
        } catch (error) {
          console.error('[novel-writer] failed to stop LAN listener:', error);
        }
        try {
          dispose();
        } catch (error) {
          console.error('[novel-writer] failed to dispose routes:', error);
        }
      };
    }, 'novel-writer:http');
  });
}

/** Exposed for tests/tooling that import this module directly. */
export function _routeState() {
  return { ...state };
}
