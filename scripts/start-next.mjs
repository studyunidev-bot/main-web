import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { constants, networkInterfaces } from "node:os";

const nextCli = createRequire(import.meta.url).resolve("next/dist/bin/next");
const args = process.argv.slice(2);
const hasExplicitPort = process.env.PORT !== undefined || args.some(
  (arg) => arg === "--port" || arg.startsWith("--port=") || arg.startsWith("-p"),
);

let server;
let stopSignal;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    stopSignal = signal;
    server?.kill(signal);
  });
}

async function isPortInUse(port) {
  // macOS can bind a wildcard even when the port is in use on a specific interface.
  const hosts = new Set(["0.0.0.0", "::", "127.0.0.1", "::1"]);
  for (const [name, addresses] of Object.entries(networkInterfaces())) {
    for (const { address, scopeid } of addresses ?? []) {
      hosts.add(scopeid ? `${address}%${name}` : address);
    }
  }
  for (const host of hosts) {
    const inUse = await new Promise((resolve, reject) => {
      const probe = createServer();
      probe.once("error", (error) => {
        if (error.code === "EADDRINUSE") resolve(true);
        else if (error.code === "EAFNOSUPPORT" || error.code === "EADDRNOTAVAIL") resolve(false);
        else reject(error);
      });
      probe.listen(port, host, () => probe.close(() => resolve(false)));
    });
    if (inUse) return true;
  }
  return false;
}

function startNext(options, checkPortAvailability = false) {
  return new Promise((resolve, reject) => {
    const output = checkPortAvailability ? "pipe" : "inherit";
    server = spawn(process.execPath, [nextCli, "start", ...options], {
      stdio: ["inherit", output, output],
    });
    let startupErrors = "";
    let outputTail = "";
    let listening = false;

    server.stderr?.setEncoding("utf8").on("data", (chunk) => {
      if (listening) process.stderr.write(chunk);
      else startupErrors += chunk;
    });
    server.stdout?.setEncoding("utf8").on("data", (chunk) => {
      if (!listening) {
        const startupOutput = outputTail + chunk;
        listening = startupOutput.includes("Local:");
        outputTail = startupOutput.slice(-6);
        if (listening) {
          process.stderr.write(startupErrors);
          startupErrors = "";
        }
      }
      process.stdout.write(chunk);
    });

    server.once("error", reject);
    server.once("close", (code, signal) => {
      server = undefined;
      const portUnavailable = !stopSignal && code === 1 &&
        /listen EADDRINUSE|Bad port: "\d+" is reserved/.test(startupErrors);
      if (!portUnavailable) process.stderr.write(startupErrors);
      resolve({ code, signal, portUnavailable });
    });
  });
}

async function startOnAvailablePort() {
  for (let port = 3000; port <= 65535; port += 1) {
    const inUse = await isPortInUse(port);
    if (stopSignal) return { signal: stopSignal };
    if (!inUse) {
      const result = await startNext(["--port", String(port), ...args], true);
      if (!result.portUnavailable) return result;
    }
    if (port < 65535) console.log(`Port ${port} is unavailable. Trying port ${port + 1}.`);
  }
  console.error("No usable port found from 3000 through 65535.");
  return { code: 1 };
}

const wantsHelp = args.includes("--help") || args.includes("-h");
const result = hasExplicitPort || wantsHelp ? await startNext(args) : await startOnAvailablePort();
process.exitCode = result.signal ? 128 + constants.signals[result.signal] : result.code;
