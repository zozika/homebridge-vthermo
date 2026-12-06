/**
 * Process-wide matter.js switches, set before matter.js builds its environment.
 *
 * matter.js assumes it is the whole program: it reads ~/.matter/config.json and the command line,
 * handles SIGINT/SIGTERM, reprints uncaught errors and sets the process exit code. Inside Homebridge
 * all of that belongs to Homebridge (which switches the same things off for its own matter.js copy
 * since 2.6), and the plugin closes its controller from the "shutdown" event itself.
 *
 * MATTER_* environment variables keep working on purpose, for debugging.
 *
 * Import this module before any other matter.js module.
 */
import { config } from "@matter/nodejs/config";

const SWITCHED_OFF = [
  "loadConfigFile",
  "loadProcessArgv",
  "trapProcessSignals",
  "trapUnhandledErrors",
  "setProcessExitCodeOnError",
] as const;

for (const name of SWITCHED_OFF) {
  try {
    config[name] = false;
  } catch {
    // matter.js was already initialised (another import got there first); keep its defaults.
  }
}
