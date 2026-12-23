// config.js lo genera build.mjs; si no existe, la app funciona en modo local
const { firebaseConfig = {}, gtmId = "" } = await import("./config.js").catch(() => ({}));
if (gtmId) {
  (window.dataLayer ||= []).push({ "gtm.start": Date.now(), event: "gtm.js" });
  const tag = document.createElement("script");
  tag.async = true; tag.src = "https://www.googletagmanager.com/gtm.js?id=" + gtmId;
  document.head.append(tag);
}

const { IDIOMAS, T } = await import("./idiomas.js");
const { receta } = await import("./recetas.js");
const { MCMETA, VERSION } = await import("./minecraft.js");
const $ = id => document.getElementById(id);
const decir = t => $("msg").textContent = t;
let db, fb, code, porClave = {}, stop;

if (firebaseConfig.databaseURL) {
  try {
    const v = "https://www.gstatic.com/firebasejs/10.14.1/";
    const app = await import(v + "firebase-app.js");
    fb = await import(v + "firebase-database.js");
    const firebaseApp = app.initializeApp(firebaseConfig);
    if (firebaseConfig.measurementId) {
      import(v + "firebase-analytics.js").then(async a => {
        // page_location sin el # para no enviar el código de sesión
        if (await a.isSupported()) a.initializeAnalytics(firebaseApp, { config: { page_location: location.origin + location.pathname } });
      }).catch(() => {});
    }
    db = fb.getDatabase(firebaseApp);
  } catch {
    db = undefined;
    decir(tr("sinFirebase"));
  }
} else decir(T.local[0]);

const leerLocal = c => JSON.parse(localStorage.getItem("s:" + c) || "null");
const guardarLocal = data => localStorage.setItem("s:" + code, JSON.stringify(data));

const nick = () => $("nick").value.trim() || "Steve";
const uid = crypto.randomUUID();
let previos = null, stopUsers, stopCon;

// nombres del juego: en la sesión se guarda en español y se muestra en tu idioma
const ids = {}, idiomas = {};
let idioma = localStorage.getItem("lang") || IDIOMAS.find(([c]) => c.startsWith(navigator.language.slice(0, 2)))?.[0] || "es_es";
const tr = (k, ...a) => T[k][IDIOMAS.findIndex(([c]) => c === idioma)].replace(/\{(\d)\}/g, (_, i) => a[i]);
const idDe = n => ids[n.toLowerCase()] || n.toLowerCase().replaceAll(" ", "_");
const mostrar = n => idiomas[idioma]?.[idDe(n)] || n;
const guardado = n => idiomas.es_es?.[idDe(n)] || n;

async function cargarNombres(c) {
  if (idiomas[c]) return;
  const d = await (await fetch(`${MCMETA}${VERSION}-assets-json/assets/minecraft/lang/${c}.json`)).json();
  const mapa = {};
  for (const [k, v] of Object.entries(d)) {
    const m = k.match(/^(block|item)\.minecraft\.(\w+)$/);
    if (m) { mapa[m[2]] = v; ids[v.toLowerCase()] = m[2]; }
  }
  idiomas[c] = mapa;
}

function icono(it) {
  const id = idDe(it.n);
  const base = `${MCMETA}${VERSION}-assets/assets/minecraft/textures/`;
  const urls = [`https://mc.nerothe.com/img/${VERSION}/minecraft_${id}.png`, `https://mc.nerothe.com/img/1.21.4/minecraft_${id}.png`, `${base}item/${id}.png`, `${base}block/${id}.png`];
  const img = new Image(); img.alt = ""; img.loading = "lazy";
  img.onerror = () => urls.length ? img.src = urls.shift() : img.style.visibility = "hidden";
  img.src = urls.shift();
  return img;
}

// cuántos caben en un stack, según los datos del juego
let pilas = {};
const tamStack = n => pilas[idDe(n)]?.["minecraft:max_stack_size"] || 64;

function cantidad({ n, t }) {
  const s = tamStack(n);
  return `${t} × ${mostrar(n)}` + (s > 1 && t > s ? ` (${Math.floor(t / s)} stacks + ${t % s})` : "");
}

function jugadores(nombres) {
  $("jugadores").replaceChildren(...nombres.map(n => {
    const chip = document.createElement("span"), img = new Image();
    img.src = `https://mc-heads.net/avatar/${encodeURIComponent(n)}/32`; img.alt = "";
    chip.append(img, n);
    return chip;
  }));
}

function parsear(texto, nombre) {
  if (nombre.toLowerCase().endsWith(".json")) {
    return JSON.parse(texto).map(m => ({
      n: m.Item.replace("minecraft:", "").replaceAll("_", " "), t: m.Count
    }));
  }
  return texto.split("\n").map(l => l.split("|").map(s => s.trim()))
    .filter(p => p.length >= 6 && /^\d+$/.test(p[2]))
    .map(p => ({ n: p[1], t: Number(p[2]) }));
}

function pintar(data, animar) {
  const primera = !previos || animar;
  porClave = Object.fromEntries(Object.entries(data?.items || {}).filter(([, it]) => it?.n));
  const items = Object.values(porClave);
  $("lista").replaceChildren(...Object.entries(porClave).map(([k, it], i) => {
    const li = document.createElement("li"), label = document.createElement("label");
    const box = document.createElement("input"), name = document.createElement("span");
    const extra = document.createElement("small");
    li.className = it.ok ? "done" : "";
    if (!primera) { li.style.animation = "none"; if (it.ok && previos[k] === false) li.classList.add("nuevo"); }
    else li.style.animationDelay = i * 30 + "ms";
    box.type = "checkbox"; box.checked = !!it.ok;
    box.onchange = () => marcar(k, box.checked);
    const quitar = document.createElement("button");
    quitar.type = "button"; quitar.className = "quitar"; quitar.textContent = "✕";
    quitar.setAttribute("aria-label", tr("quitar", mostrar(it.n)));
    quitar.onclick = () => confirm(tr("quitar", mostrar(it.n))) && borrar(k);
    name.textContent = cantidad(it);
    extra.textContent = it.ok ? it.por || "" : "";
    name.append(extra); const ver = document.createElement("button");
    ver.type = "button"; ver.className = "ver"; ver.textContent = "E";
    ver.setAttribute("aria-label", tr("verReceta", mostrar(it.n)));
    ver.onclick = () => verReceta(it);
    li.dataset.k = k;
    label.append(icono(it), name, box); li.append(label, quitar, ver);
    return li;
  }));
  previos = Object.fromEntries(Object.entries(porClave).map(([k, it]) => [k, !!it.ok]));
  const hechos = items.filter(i => i.ok).length;
  $("avance").textContent = items.length ? tr("listos", hechos, items.length) : tr("vacia");
  $("barra").value = items.length ? hechos / items.length : 0;
}

const fallo = () => decir(tr("noGuardar"));
const refItem = k => fb.ref(db, `sesiones/${code}/items/${k}`);
function guardarItems() { guardarLocal({ items: porClave }); pintar({ items: porClave }); }

async function marcar(k, ok) {
  const cambio = { ok, por: nick() };
  try {
    if (db) await fb.update(refItem(k), cambio);
    else { Object.assign(porClave[k], cambio); guardarItems(); }
  } catch { fallo(); }
}

async function borrar(k) {
  try {
    if (db) await fb.remove(refItem(k));
    else { delete porClave[k]; guardarItems(); }
  } catch { fallo(); }
}

// buscador con iconos (ignora tildes y mayúsculas)
const simple = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
let activa = -1;

function cerrar() {
  $("sugerencias").hidden = true; activa = -1;
  $("item").setAttribute("aria-expanded", "false");
  $("item").removeAttribute("aria-activedescendant");
}

function elegir(n) { $("item").value = n; cerrar(); $("sueltos").select(); }

function sugerir() {
  const q = simple($("item").value.trim());
  const nombres = Object.entries(idiomas[idioma] || {})
    .filter(([id, n]) => !/(^|_)air$/.test(id) && simple(n).includes(q))
    .map(([, n]) => n)
    .sort((a, b) => simple(b).startsWith(q) - simple(a).startsWith(q) || a.localeCompare(b));
  if (!nombres.length) return cerrar();
  $("sugerencias").replaceChildren(...nombres.map((n, i) => {
    const op = document.createElement("div");
    op.id = "op" + i; op.setAttribute("role", "option"); op.dataset.n = n;
    op.append(icono({ n }), n);
    op.onpointerdown = e => e.preventDefault(); // no quitar el foco antes del clic
    op.onclick = () => elegir(n);
    return op;
  }));
  activa = -1;
  $("item").removeAttribute("aria-activedescendant");
  $("sugerencias").hidden = false; $("sugerencias").scrollTop = 0;
  $("item").setAttribute("aria-expanded", "true");
}

$("item").oninput = $("item").onfocus = sugerir;
$("item").onclick = () => $("sugerencias").hidden && sugerir();
$("item").onblur = cerrar;
$("item").onkeydown = e => {
  const ops = [...$("sugerencias").children];
  if ($("sugerencias").hidden) { if (e.key === "ArrowDown") sugerir(); return; }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    activa = e.key === "ArrowDown" ? (activa + 1) % ops.length : (activa <= 0 ? ops.length : activa) - 1;
    ops.forEach((o, i) => o.setAttribute("aria-selected", i === activa));
    ops[activa].scrollIntoView({ block: "nearest" });
    $("item").setAttribute("aria-activedescendant", ops[activa].id);
  } else if (e.key === "Enter" && activa >= 0) { e.preventDefault(); elegir(ops[activa].dataset.n); }
  else if (e.key === "Escape") { e.preventDefault(); cerrar(); }
};

$("nuevo").onsubmit = async e => {
  e.preventDefault();
  cerrar();
  const texto = $("item").value.trim().replace(/\s+/g, " ");
  const n = guardado(texto);
  const t = Math.floor(Number($("stacks").value)) * tamStack(n) + Math.floor(Number($("sueltos").value));
  if (!texto || !(t > 0)) return decir(tr("falta"));
  // si ya está en la lista, se suma la cantidad
  const [k, it] = Object.entries(porClave).find(([, x]) => idDe(x.n) === idDe(n)) || [];
  try {
    if (db) {
      if (k) await fb.update(refItem(k), { t: fb.increment(t), ok: false });
      else await fb.set(fb.push(fb.ref(db, `sesiones/${code}/items`)), { n, t });
    } else {
      if (k) Object.assign(it, { t: it.t + t, ok: false });
      else porClave["m" + Date.now().toString(36)] = { n, t };
      guardarItems();
    }
    decir(tr(k ? "sumada" : "anadido"));
    $("item").value = ""; $("stacks").value = 0; $("sueltos").value = 1; $("item").blur();
  } catch { fallo(); }
};

function entrar(c) {
  code = c; previos = null;
  $("cod").textContent = c;
  $("inicio").hidden = true; $("sesion").hidden = false;
  if (db) stop = fb.onValue(fb.ref(db, "sesiones/" + c), s => pintar(s.val()),
    () => decir(tr("sinPermiso")));
  else { pintar(leerLocal(c)); jugadores([nick()]); }
  if (db) {
    const yo = fb.ref(db, `sesiones/${c}/users/${uid}`);
    stopCon = fb.onValue(fb.ref(db, ".info/connected"), s => {
      if (s.val()) fb.onDisconnect(yo).remove().then(() => fb.set(yo, nick()));
    });
    stopUsers = fb.onValue(fb.ref(db, `sesiones/${c}/users`), s => jugadores(Object.values(s.val() || {})));
  }
}

$("crear").onclick = async () => {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const c = [...crypto.getRandomValues(new Uint8Array(6))].map(x => abc[x % abc.length]).join("");
  try {
    if (db) await fb.set(fb.ref(db, "sesiones/" + c), { creada: Date.now() });
    else localStorage.setItem("s:" + c, JSON.stringify({ items: [] }));
    entrar(c);
  } catch { decir(tr("noCrear")); }
};

$("unir").onclick = async () => {
  const c = $("codigo").value.trim().toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(c)) return decir(tr("seis"));
  try {
    const existe = db ? (await fb.get(fb.ref(db, "sesiones/" + c))).exists() : !!leerLocal(c);
    existe ? entrar(c) : decir(tr("noExiste"));
  } catch { decir(tr("noConectar")); }
};

$("archivo").onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const nuevos = parsear(await f.text(), f.name).map(x => ({ ...x, n: guardado(x.n) }));
    if (!nuevos.length) throw 0;
    if (Object.keys(porClave).length && !confirm(tr("reemplazar"))) { e.target.value = ""; return; }
    if (db) await fb.set(fb.ref(db, `sesiones/${code}/items`), nuevos);
    else { guardarLocal({ items: nuevos }); pintar({ items: nuevos }); }
    decir(tr("subida"));
  } catch { decir(tr("malArchivo")); }
  e.target.value = "";
};

$("version").textContent += ", Minecraft " + VERSION;
fetch(`${MCMETA}${VERSION}-summary/item_components/data.min.json`)
  .then(r => r.json()).then(d => { pilas = d; if (code) pintar({ items: porClave }, true); })
  .catch(() => {});

// suma los materiales base de todo lo que falta por juntar
$("totales").onclick = async () => {
  const faltan = Object.values(porClave).filter(it => !it.ok);
  $("titulo").textContent = tr("faltan");
  $("detalle").textContent = tr(faltan.length ? "calculando" : "nada");
  $("receta").showModal();
  if (!faltan.length) return;
  const suma = {};
  const sumar = (id, t) => suma[id] = (suma[id] || 0) + t;
  const recorrer = partes => partes.forEach(p => p.hijos ? recorrer(p.hijos.partes) : sumar(p.id, p.cantidad));
  try {
    for (const it of faltan) {
      const id = idDe(it.n);
      const r = await receta(id, it.t);
      r ? recorrer(r.partes) : sumar(id, it.t);
    }
    $("detalle").replaceChildren(filas(Object.entries(suma).sort((a, b) => b[1] - a[1])
      .map(([id, cantidad]) => ({ id, cantidad }))));
  } catch { $("detalle").textContent = tr("sinRecetas"); }
};

const TEXTOS = [["#nick","placeholder","nick"],["#crear","textContent","crear"],["#codigo","placeholder","codigo"],["#unir","textContent","unir"],
  ["aside small:first-child","textContent","codSesion"],["#copiar","textContent","copiar"],["#salir","textContent","salir"],["#totales","textContent","totales"],
  [".subir","firstChild","subir"],["aside small:last-child","textContent","reemplaza"],["#item","placeholder","buscar"],[".num:has(#sueltos)","firstChild","cantidadItems"],
  ["#nuevo > button","textContent","anadir"],[".pista","textContent","pista"],["#receta form button","textContent","cerrar"]];

async function aplicarIdioma() {
  document.documentElement.lang = idioma.slice(0, 2);
  for (const [sel, prop, k] of TEXTOS) {
    const el = document.querySelector(sel);
    if (prop === "firstChild") el.firstChild.textContent = tr(k); else el[prop] = tr(k);
  }
  decir(db ? "" : tr("local"));
  if (code) pintar({ items: porClave }, true);
  await Promise.all(["es_es", "en_us", idioma].map(cargarNombres)).catch(() => {});
  if (code) pintar({ items: porClave }, true);
}

$("idioma").replaceChildren(...IDIOMAS.map(([c, n]) => new Option(n, c)));
$("idioma").value = idioma;
$("idioma").onchange = () => { idioma = $("idioma").value; localStorage.setItem("lang", idioma); aplicarIdioma(); };
aplicarIdioma();

// receta: mouse sobre el item + tecla E
function filas(partes) {
  const ul = document.createElement("ul");
  ul.append(...partes.map(p => {
    const li = document.createElement("li"), fila = document.createElement("div");
    const n = idiomas[idioma]?.[p.id] || p.id.replaceAll("_", " ");
    fila.append(icono({ n }), cantidad({ n, t: p.cantidad }) + (p.varios ? ` (${tr("similar")})` : ""));
    li.append(fila);
    if (p.hijos) li.append(filas(p.hijos.partes));
    return li;
  }));
  return ul;
}

async function verReceta(it) {
  $("titulo").textContent = tr("para", cantidad(it));
  $("detalle").textContent = tr("buscando");
  if (!$("receta").open) $("receta").showModal();
  const pedido = $("titulo").textContent;
  try {
    const r = await receta(idDe(it.n), it.t);
    if ($("titulo").textContent !== pedido) return;
    if (!r) return $("detalle").textContent = tr("noFabrica");
    $("detalle").replaceChildren(tr(r.fundir ? "fundir" : "necesitas"), filas(r.partes));
  } catch { $("detalle").textContent = tr("sinRecetas"); }
}

document.addEventListener("keydown", e => {
  if (e.key.toLowerCase() !== "e" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if ($("receta").open) return $("receta").close();
  if (e.target.matches("input:not([type=checkbox]), textarea")) {
    if (e.target.type !== "number") return; // no interrumpir al escribir
  }
  const li = document.querySelector("#lista li:hover") || document.activeElement.closest("#lista li");
  if (li && porClave[li.dataset.k]) { e.preventDefault(); verReceta(porClave[li.dataset.k]); }
});

$("copiar").onclick = () => navigator.clipboard.writeText(code)
  .then(() => decir(tr("copiado")), () => decir(tr("noCopiar")));
$("salir").onclick = () => {
  stop?.(); stopUsers?.(); stopCon?.();
  if (db) fb.remove(fb.ref(db, `sesiones/${code}/users/${uid}`));
  code = null;
  $("sesion").hidden = true; $("inicio").hidden = false;
};
$("codigo").value = location.hash.slice(1);
