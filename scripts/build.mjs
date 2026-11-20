// Construit dist/firefox, dist/edge et leurs .zip (voir scripts/lib/build.mjs).
// Exemples : npm run build ; npm run build -- --api http://localhost:8080 --site http://localhost:5173
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "./lib/build.mjs";

main(process.argv.slice(2), join(dirname(fileURLToPath(import.meta.url)), ".."), (line) => console.log(line));
