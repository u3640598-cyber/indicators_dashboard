/**
 * Copy the repository-level Social Media filter pipeline into the Next.js
 * project root so Turbopack can bundle it. The canonical editable source of
 * truth stays at ../filter/ (repository root). Runs automatically on
 * `predev` and `prebuild`.
 */
import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(scriptDir, "..");
const sourceDir = path.resolve(frontendDir, "..", "filter");
const targetDir = path.resolve(frontendDir, "filter");

mkdirSync(targetDir, { recursive: true });
for (const filename of ["pass-through.mjs", "account-filter.mjs", "tag-filter.mjs", "index.mjs", "index.d.mts"]) {
  copyFileSync(path.join(sourceDir, filename), path.join(targetDir, filename));
}
console.log("Synced filter pipeline from ../filter to ./filter");
