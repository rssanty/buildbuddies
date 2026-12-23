// config.js lo genera build.mjs; si no existe, la app funciona en modo local
const { firebaseConfig = {}, gtmId = "" } = await import("./config.js").catch(() => ({}));
if (gtmId) {
  (window.dataLayer ||= []).push({ "gtm.start": Date.now(), event: "gtm.js" });
  const tag = document.createElement("script");
  tag.async = true; tag.src = "https://www.googletagmanager.com/gtm.js?id=" + gtmId;
  document.head.append(tag);
}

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
    decir("Sin conexión con Firebase: modo local.");
  }
} else decir("Modo local: falta configurar Firebase, tus amigos aún no pueden unirse.");

const leerLocal = c => JSON.parse(localStorage.getItem("s:" + c) || "null");
const guardarLocal = data => localStorage.setItem("s:" + code, JSON.stringify(data));

const nick = () => $("nick").value.trim() || "Steve";
const uid = crypto.randomUUID();
let previos = null, stopUsers, stopCon;

// nombres en español -> id del juego (para los iconos del .txt)
const ids = {}, canon = {}; // canon: minúsculas -> nombre oficial
fetch(`${MCMETA}${VERSION}-assets-json/assets/minecraft/lang/es_es.json`)
  .then(r => r.json()).then(d => {
    for (const [k, v] of Object.entries(d)) {
      const m = k.match(/^(block|item)\.minecraft\.(\w+)$/);
      if (m) { ids[v] = m[2]; canon[v.toLowerCase()] = v; }
    }
    if (document.activeElement === $("item")) sugerir();
    if (code) pintar({ items: porClave }, true);
  }).catch(() => {});

function icono(it) {
  const id = ids[it.n] || it.n.replaceAll(" ", "_");
  const base = `${MCMETA}${VERSION}-assets/assets/minecraft/textures/`;
  const urls = [`https://mc.nerothe.com/img/${VERSION}/minecraft_${id}.png`, `https://mc.nerothe.com/img/1.21.4/minecraft_${id}.png`, `${base}item/${id}.png`, `${base}block/${id}.png`];
  const img = new Image(); img.alt = ""; img.loading = "lazy";
  img.onerror = () => urls.length ? img.src = urls.shift() : img.style.visibility = "hidden";
  img.src = urls.shift();
  return img;
}

// cuántos caben en un stack, según los datos del juego
let pilas = {};
const tamStack = n => pilas[ids[n] || n.toLowerCase().replaceAll(" ", "_")]?.["minecraft:max_stack_size"] || 64;

function cantidad({ n, t }) {
  const s = tamStack(n);
  return `${t} × ${n}` + (s > 1 && t > s ? ` (${Math.floor(t / s)} stacks + ${t % s})` : "");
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
    quitar.setAttribute("aria-label", "Quitar " + it.n);
    quitar.onclick = () => confirm(`¿Quitar ${it.n} de la lista?`) && borrar(k);
    name.textContent = cantidad(it);
    extra.textContent = it.ok ? it.por || "" : "";
    name.append(extra); const ver = document.createElement("button");
    ver.type = "button"; ver.className = "ver"; ver.textContent = "E";
    ver.setAttribute("aria-label", "Ver receta de " + it.n);
    ver.onclick = () => verReceta(it);
    li.dataset.k = k;
    label.append(icono(it), name, box); li.append(label, quitar, ver);
    return li;
  }));
  previos = Object.fromEntries(Object.entries(porClave).map(([k, it]) => [k, !!it.ok]));
  const hechos = items.filter(i => i.ok).length;
  $("avance").textContent = items.length ? `${hechos} de ${items.length} materiales listos` : "Sube una lista o añade tu primer item.";
  $("barra").value = items.length ? hechos / items.length : 0;
}

const fallo = () => decir("No se pudo guardar. Revisa tu conexión y las reglas de Firebase.");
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
  const nombres = Object.keys(ids)
    .filter(n => !/(^|_)air$/.test(ids[n]) && simple(n).includes(q))
    .sort((a, b) => simple(b).startsWith(q) - simple(a).startsWith(q) || a.localeCompare(b, "es"));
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
  const n = canon[texto.toLowerCase()] || texto;
  const t = Math.floor(Number($("stacks").value)) * tamStack(n) + Math.floor(Number($("sueltos").value));
  if (!texto || !(t > 0)) return decir("Escribe un item y una cantidad.");
  // si ya está en la lista, se suma la cantidad
  const [k, it] = Object.entries(porClave).find(([, x]) => x.n.toLowerCase() === n.toLowerCase()) || [];
  try {
    if (db) {
      if (k) await fb.update(refItem(k), { t: fb.increment(t), ok: false });
      else await fb.set(fb.push(fb.ref(db, `sesiones/${code}/items`)), { n, t });
    } else {
      if (k) Object.assign(it, { t: it.t + t, ok: false });
      else porClave["m" + Date.now().toString(36)] = { n, t };
      guardarItems();
    }
    decir(k ? "Cantidad sumada." : "Item añadido.");
    $("item").value = ""; $("stacks").value = 0; $("sueltos").value = 1; $("item").focus();
  } catch { fallo(); }
};

function entrar(c) {
  code = c; previos = null;
  $("cod").textContent = c;
  $("inicio").hidden = true; $("sesion").hidden = false;
  if (db) stop = fb.onValue(fb.ref(db, "sesiones/" + c), s => pintar(s.val()),
    () => decir("Sin permiso para leer la sesión."));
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
  } catch { decir("No se pudo crear la sesión."); }
};

$("unir").onclick = async () => {
  const c = $("codigo").value.trim().toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(c)) return decir("El código tiene 6 caracteres.");
  try {
    const existe = db ? (await fb.get(fb.ref(db, "sesiones/" + c))).exists() : !!leerLocal(c);
    existe ? entrar(c) : decir("No existe una sesión con ese código.");
  } catch { decir("No se pudo conectar."); }
};

$("archivo").onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const nuevos = parsear(await f.text(), f.name);
    if (!nuevos.length) throw 0;
    if (Object.keys(porClave).length && !confirm("Esto reemplaza la lista actual. ¿Continuar?")) { e.target.value = ""; return; }
    if (db) await fb.set(fb.ref(db, `sesiones/${code}/items`), nuevos);
    else { guardarLocal({ items: nuevos }); pintar({ items: nuevos }); }
    decir("Lista subida.");
  } catch { decir("No pude cargar ese archivo. Usa el .json o .txt de Litematica."); }
  e.target.value = "";
};

$("version").textContent += ", Minecraft " + VERSION;
fetch(`${MCMETA}${VERSION}-summary/item_components/data.min.json`)
  .then(r => r.json()).then(d => { pilas = d; if (code) pintar({ items: porClave }, true); })
  .catch(() => {});

// suma los materiales base de todo lo que falta por juntar
$("totales").onclick = async () => {
  const faltan = Object.values(porClave).filter(it => !it.ok);
  $("titulo").textContent = "Materiales que faltan";
  $("detalle").textContent = faltan.length ? "Calculando…" : "No falta nada en la lista.";
  $("receta").showModal();
  if (!faltan.length) return;
  const suma = {};
  const sumar = (id, t) => suma[id] = (suma[id] || 0) + t;
  const recorrer = partes => partes.forEach(p => p.hijos ? recorrer(p.hijos.partes) : sumar(p.id, p.cantidad));
  try {
    for (const it of faltan) {
      const id = ids[canon[it.n.toLowerCase()]] || it.n.toLowerCase().replaceAll(" ", "_");
      const r = await receta(id, it.t);
      r ? recorrer(r.partes) : sumar(id, it.t);
    }
    $("detalle").replaceChildren(filas(Object.entries(suma).sort((a, b) => b[1] - a[1])
      .map(([id, cantidad]) => ({ id, cantidad }))));
  } catch { $("detalle").textContent = "No pude descargar las recetas. Revisa tu conexión."; }
};

// receta: mouse sobre el item + tecla E
function filas(partes) {
  const ul = document.createElement("ul");
  ul.append(...partes.map(p => {
    const li = document.createElement("li"), fila = document.createElement("div");
    const n = Object.keys(ids).find(x => ids[x] === p.id) || p.id.replaceAll("_", " ");
    fila.append(icono({ n }), cantidad({ n, t: p.cantidad }) + (p.varios ? " (u otro similar)" : ""));
    li.append(fila);
    if (p.hijos) li.append(filas(p.hijos.partes));
    return li;
  }));
  return ul;
}

async function verReceta(it) {
  $("titulo").textContent = "Para " + cantidad(it);
  $("detalle").textContent = "Buscando receta…";
  if (!$("receta").open) $("receta").showModal();
  const pedido = $("titulo").textContent;
  try {
    const r = await receta(ids[canon[it.n.toLowerCase()]] || it.n.toLowerCase().replaceAll(" ", "_"), it.t);
    if ($("titulo").textContent !== pedido) return;
    if (!r) return $("detalle").textContent = "Este item no se fabrica: hay que conseguirlo en el juego.";
    $("detalle").replaceChildren(r.fundir ? "Hay que fundir:" : "Necesitas:", filas(r.partes));
  } catch { $("detalle").textContent = "No pude descargar las recetas. Revisa tu conexión."; }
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
  .then(() => decir("Código copiado."), () => decir("No se pudo copiar."));
$("salir").onclick = () => {
  stop?.(); stopUsers?.(); stopCon?.();
  if (db) fb.remove(fb.ref(db, `sesiones/${code}/users/${uid}`));
  code = null;
  $("sesion").hidden = true; $("inicio").hidden = false;
};
$("codigo").value = location.hash.slice(1);
