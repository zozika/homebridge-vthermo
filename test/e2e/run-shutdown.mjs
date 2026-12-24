// Starts a real Homebridge with this plugin, waits until it heats, stops it with SIGTERM and checks
// that the relay is off. The virtual device must be running (freshly started, not paired).
// Usage: MATTER_MDNS_NETWORKINTERFACE=en0 node test/e2e/run-shutdown.mjs [child]
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { MatterControllerClient } from "../../dist/matter-client.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const relayState = () => fetch("http://127.0.0.1:5599/relay").then((response) => response.text());
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const storagePath = await mkdtemp(join(tmpdir(), "vthermo-shutdown-"));

const client = new MatterControllerClient({ log: { info() {}, warn() {}, error: console.log, debug() {} }, storagePath });
await client.start();
await client.commissionDevice("", "34970112332");
const snapshot = await client.buildUiSnapshot({ discover: false });
await client.close();

await writeFile(join(storagePath, "config.json"), JSON.stringify({
  bridge: { name: "vthermo-e2e", username: "0E:AA:BB:CC:EE:01", port: 51980, pin: "031-45-155" },
  platforms: [{
    platform: "VthermoPlatform",
    name: "Vthermo",
    ...(process.argv[2] === "child" ? { _bridge: { username: "0E:AA:BB:CC:EE:02", port: 51981 } } : {}),
    thermostats: [{
      name: "Test",
      temperatureSources: [snapshot.temperatureSources[0].reference],
      switchTarget: snapshot.switchTargets[0].reference,
      checkIntervalSeconds: 5,
      minOnMinutes: 10,
    }],
  }],
}));

const plugins = join(storagePath, "plugins");
await mkdir(plugins);
await symlink(root, join(plugins, "homebridge-vthermo"));
const homebridge = spawn(process.execPath, [
  join(root, "node_modules/homebridge/bin/homebridge.js"), "-U", storagePath, "-P", plugins, "--strict-plugin-resolution",
], { stdio: ["ignore", "pipe", "pipe"] });
let output = "";
homebridge.stdout.on("data", (data) => { output += data; });
homebridge.stderr.on("data", (data) => { output += data; });

try {
  const deadline = Date.now() + 60_000;
  while (await relayState() !== "true") {
    assert.ok(Date.now() < deadline, `relay never switched on\n${output}`);
    await wait(500);
  }
  const stoppedAt = Date.now();
  const exited = new Promise((resolve) => homebridge.on("exit", resolve));
  homebridge.kill("SIGTERM");
  await exited;
  console.log("STEP stopped in ms", Date.now() - stoppedAt);
  assert.equal(await relayState(), "false", output);
  assert.match(output, /Homebridge is stopping, turning .* off/);
  console.log("E2E SHUTDOWN OK");
} finally {
  homebridge.kill("SIGKILL");
}
process.exit(0);
