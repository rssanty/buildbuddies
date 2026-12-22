import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";

const config = {};
const gtm = readFileSync(".env", "utf8").match(/^GTM_ID=(GTM-\w+)/m)?.[1] ?? "";
for (const linea of readFileSync(".env", "utf8").split(/\r?\n/)) {
  const m = linea.match(/^\s*FIREBASE_(\w+)\s*=\s*(.*?)\s*$/);
  if (m) config[m[1].toLowerCase().replace(/_(\w)/g, (_, c) => c.toUpperCase()).replace(/Url$/, "URL")] = m[2];
}
if (!config.databaseURL) throw new Error("Falta FIREBASE_DATABASE_URL en .env");
mkdirSync("dist", { recursive: true });
copyFileSync("index.html", "dist/index.html");
writeFileSync("dist/config.js", `export const firebaseConfig = ${JSON.stringify(config, null, 2)};\nexport const gtmId = "${gtm}";\n`);
