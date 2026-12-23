// Última versión estable de Minecraft Java; si no hay conexión usa la de respaldo
export const MCMETA = "https://raw.githubusercontent.com/misode/mcmeta/";
export const VERSION = await fetch(MCMETA + "summary/versions/data.min.json", { signal: AbortSignal.timeout(5000) })
  .then(r => r.json())
  .then(lista => lista.find(v => v.type === "release").id)
  .catch(() => "26.4.1");
