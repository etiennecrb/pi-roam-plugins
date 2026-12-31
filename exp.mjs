import { spawnSync } from "node:child_process";
import { copyFileSync } from "node:fs";
const v = process.argv[2].includes("old") ? "old" : "new";
copyFileSync(`x/${v}.ts.txt`, "config-backup/settings.ts");
for (let i = 0; i < 12; i++) {
	const r = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", "--import", "@earendil-works/pi-roam/v1/testing/register", "--test", "--test-force-exit", "--test-timeout=60000", "--test-name-pattern=fills", "config-backup/test/pi.test.ts"], { encoding: "utf8" });
	console.log(`RESULT ${v} ${/^(✔|✖) fills.*?\((\d+)/m.exec(r.stdout)?.slice(1).join(" ")} ${/blocked by policy \(gone\)/.test(r.stdout) ? "gone" : ""}`);
}
