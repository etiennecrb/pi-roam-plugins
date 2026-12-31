import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
const file = process.argv[2];
const at = () => Math.round(performance.now());
const chrome = () => {
	const s = at();
	const r = spawnSync(process.env.CHROMIUM_BIN, ["--headless=new", "--no-sandbox", "--disable-gpu", `--user-data-dir=${mkdtempSync("/tmp/w-")}`, "--dump-dom", "about:blank"], { timeout: 100000 });
	console.log(`RESULT chrome ${at() - s}ms status ${r.status}`);
};
if (file.includes("warm")) { chrome(); chrome(); }
const vm = spawn("vmstat", ["-w", "2"], { stdio: ["ignore", "pipe", "ignore"] });
let out = "";
vm.stdout.on("data", (d) => { out += d; });
const t = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "--import", "@earendil-works/pi-roam/v1/testing/register", "--test", "--test-force-exit", "--test-timeout=170000", file], { stdio: "inherit", env: { ...process.env, PI_ROAM_BROWSER_TESTS: "1" } });
t.on("exit", (code) => { vm.kill(); console.log(out); process.exit(code ?? 1); });
