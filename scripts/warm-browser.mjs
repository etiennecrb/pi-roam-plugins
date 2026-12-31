// Starts the browser once before its tests, for their time limit to count from there. On a machine that hasn't read
// Chrome from its disk yet, as each of CI's, its first start takes up to half a minute; the next ones, half a second.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Unset, the tests find a browser by themselves: on a person's machine, one that was started before.
const browser = process.env.CHROMIUM_BIN;
if (browser) {
	const profile = mkdtempSync(join(tmpdir(), "warm-browser-"));
	const args = ["--headless=new", "--no-sandbox", "--disable-gpu", `--user-data-dir=${profile}`, "--dump-dom"];
	const began = performance.now();
	const { status, error } = spawnSync(browser, [...args, "about:blank"], { stdio: "ignore", timeout: 120_000 });
	const took = `${Math.round(performance.now() - began)} ms`;
	// The tests say it better if it can't start at all.
	console.log(status === 0 ? `The browser started in ${took}.` : `The browser didn't start: ${error ?? status}.`);
	rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
