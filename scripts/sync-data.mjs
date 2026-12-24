// Made by Farbod Yekta.
// Copy canonical JSON data and the shared calculation engine into web/ and mobile/.
import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = ["presets.json", "tax_and_cost_defaults.json"];
for (const dir of ["web/data", "mobile/data"]) {
  mkdirSync(path.join(root, dir), { recursive: true });
  for (const f of files) copyFileSync(path.join(root, "data", f), path.join(root, dir, f));
}
copyFileSync(path.join(root, "web/calc.js"), path.join(root, "mobile/src/calc.js"));
console.log("Synced data/ -> web/data, mobile/data and web/calc.js -> mobile/src/calc.js");
