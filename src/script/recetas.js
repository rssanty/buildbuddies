// Recetas de la última versión (se descargan la primera vez que se piden)
import { MCMETA, VERSION } from "./minecraft.js";
const BASE = `${MCMETA}${VERSION}-summary/data/`;
let datos;

const corto = s => s.replace("minecraft:", "");
const bajar = async ruta => {
  const r = await fetch(BASE + ruta);
  if (!r.ok) throw new Error(r.status);
  return r.json();
};

function cargar() {
  return datos ||= Promise.all([bajar("recipe/data.min.json"), bajar("tag/item/data.min.json")])
    .then(([recetas, tags]) => {
      const porItem = {};
      for (const [nombre, r] of Object.entries(recetas)) {
        if (!/crafting_shaped|crafting_shapeless|smithing_transform|smelting/.test(r.type) || !r.result?.id) continue;
        const id = corto(r.result.id);
        // manda la receta que se llama igual que el item; fundir queda de último
        const nota = x => (x.nombre === id ? 2 : 0) + (x.r.type.endsWith("smelting") ? -4 : 0);
        const nueva = { nombre, r };
        if (!porItem[id] || nota(nueva) > nota(porItem[id])) porItem[id] = nueva;
      }
      return { porItem, tags };
    })
    .catch(e => { datos = undefined; throw e; });
}

// primera opción válida de un ingrediente; "varios" si hay alternativas
function resolver(ing, tags) {
  let v = Array.isArray(ing) ? ing[0] : ing, varios = Array.isArray(ing) && ing.length > 1;
  while (v.startsWith("#")) {
    const valores = tags[corto(v.slice(1))].values;
    varios ||= valores.length > 1;
    v = valores[0];
  }
  return { id: corto(v), varios };
}

function ingredientes(r, tags) {
  const lista = r.type.endsWith("shaped") ? [...r.pattern.join("")].filter(c => c !== " ").map(c => r.key[c])
    : r.type.endsWith("shapeless") ? r.ingredients
    : r.type.endsWith("smelting") ? [r.ingredient]
    : [r.template, r.base, r.addition];
  const suma = {};
  for (const ing of lista) {
    const x = resolver(ing, tags);
    (suma[x.id] ||= { ...x, n: 0 }).n++;
  }
  return Object.values(suma);
}

// Lingotes, pepitas y gemas no se desglosan (sus recetas van en círculo)
const BASICO = /_(ingot|nugget|dye|smithing_template)$|^(diamond|emerald|coal|redstone|lapis_lazuli|quartz|wheat|slime_ball|bone_meal)$/;

function arbol(id, total, { porItem, tags }, vistos) {
  const r = porItem[id]?.r;
  if (!r) return null;
  const veces = Math.ceil(total / (r.result.count || 1));
  return {
    fundir: r.type.endsWith("smelting"),
    partes: ingredientes(r, tags).map(x => {
      const cantidad = x.n * veces;
      const seguir = !BASICO.test(x.id) && !vistos.includes(x.id) && !porItem[x.id]?.r.type.endsWith("smelting");
      return { id: x.id, varios: x.varios, cantidad, hijos: seguir ? arbol(x.id, cantidad, { porItem, tags }, [...vistos, x.id]) : null };
    })
  };
}

export const receta = async (id, total) => arbol(id, total, await cargar(), [id]);
