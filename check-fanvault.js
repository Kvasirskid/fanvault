import { connect } from "node:net";
import { setTimeout as wait } from "node:timers/promises";

function listening(port, host) {
  return new Promise((resolve) => {
    const socket = connect({ port, host, timeout: 1000 });
    function finish(open) {
      socket.destroy();
      resolve(open);
    }
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.once("timeout", () => finish(false));
  });
}

async function fanVaultReady() {
  try {
    const response = await fetch("http://127.0.0.1:5173/", {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    return response.ok && /<title>FANVAULT\b/i.test(await response.text());
  } catch {
    return false;
  }
}

async function check() {
  const backend = () => listening(4400, "127.0.0.1");
  const frontend = () => listening(5173, "127.0.0.1");
  const starting = process.argv.includes("--wait");
  if (!starting && !(await backend()) && !(await frontend())) return 10;

  // A second launch can arrive while Vite is still compiling.
  const deadline = Date.now() + (starting ? 120000 : 20000);
  do {
    if (await backend() && await fanVaultReady()) {
      console.log("FanVault is already running at http://localhost:5173/");
      return 0;
    }
    console.log("Waiting for FanVault to finish starting...");
    await wait(2000);
  } while (Date.now() < deadline);

  console.error("FanVault did not respond. Check the original server window.");
  console.error("Port 4400:", await backend() ? "busy" : "free");
  console.error("Port 5173:", await frontend() ? "busy" : "free");
  return 1;
}

process.exitCode = await check();
