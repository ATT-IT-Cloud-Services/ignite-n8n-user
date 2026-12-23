import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const generatedSrc = join(root, "src", "generated");
const generatedDest = join(root, "dist", "generated");
if (existsSync(generatedSrc)) {
  mkdirSync(generatedDest, { recursive: true });
  for (const file of readdirSync(generatedSrc)) {
    if (!file.endsWith(".json")) continue;
    copyFileSync(join(generatedSrc, file), join(generatedDest, file));
  }
}
for (const dir of ["nodes/Ignite", "nodes/IgniteAdmin", "credentials"]) {
  const src = join(root, "src", dir);
  if (!existsSync(src)) continue;
  const dest = join(root, "dist", dir);
  for (const file of readdirSync(src)) {
    if (!file.endsWith(".svg")) continue;
    mkdirSync(dest, { recursive: true });
    copyFileSync(join(src, file), join(dest, file));
  }
}
console.log("[n8n-nodes-ignite] copied generated catalogs and icons");
