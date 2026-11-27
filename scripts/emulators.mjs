// Sobe os emuladores (banco + login de teste), salvando os dados de teste
// em .emulator-data ao fechar e recarregando na próxima vez.
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";

const DIR = ".emulator-data";
const args = ["firebase", "emulators:start", "--project", "demo-cinespin", `--export-on-exit=${DIR}`];
if (existsSync(`${DIR}/firebase-export-metadata.json`)) args.push(`--import=${DIR}`);

const child = spawn("npx", args, { stdio: "inherit", shell: true });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
