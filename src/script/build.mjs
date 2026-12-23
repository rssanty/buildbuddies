import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from "node:fs";

const config = {};
const gtm = readFileSync(".env", "utf8").match(/^GTM_ID=(GTM-\w+)/m)?.[1] ?? "";
for (const linea of readFileSync(".env", "utf8").split(/\r?\n/)) {
  const m = linea.match(/^\s*FIREBASE_(\w+)\s*=\s*(.*?)\s*$/);
  if (m) config[m[1].toLowerCase().replace(/_(\w)/g, (_, c) => c.toUpperCase()).replace(/Url$/, "URL")] = m[2];
}
if (!config.databaseURL) throw new Error("Falta FIREBASE_DATABASE_URL en .env");
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist/src/script", { recursive: true });
for (const ruta of ["index.html", "manifest.json", "src/css", "src/image", "src/script/app.js", "src/script/recetas.js", "src/script/minecraft.js", "src/script/idiomas.js"]) {
  cpSync(ruta, `dist/${ruta}`, { recursive: true });
}
writeFileSync("dist/src/script/config.js", `export const firebaseConfig = ${JSON.stringify(config, null, 2)};\nexport const gtmId = "${gtm}";\n`);
