// config.js lo genera build.mjs; si no existe, la app funciona en modo local
const { firebaseConfig = {}, gtmId = "" } = await import("./config.js").catch(() => ({}));
if (gtmId) {
  (window.dataLayer ||= []).push({ "gtm.start": Date.now(), event: "gtm.js" });
  const tag = document.createElement("script");
  tag.async = true; tag.src = "https://www.googletagmanager.com/gtm.js?id=" + gtmId;
  document.head.append(tag);
}

const $ = id => document.getElementById(id);
const decir = t => $("msg").textContent = t;
let db, fb, code, items = [], stop;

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
const ids = {};
fetch("https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.21.4/assets/minecraft/lang/es_es.json")
  .then(r => r.json()).then(d => {
    for (const [k, v] of Object.entries(d)) {
      const m = k.match(/^(block|item)\.minecraft\.(\w+)$/);
      if (m) ids[v] = m[2];
    }
    if (code) pintar({ items }, true);
  }).catch(() => {});

function icono(it) {
  const id = ids[it.n] || it.n.replaceAll(" ", "_");
  const base = "https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.21.4/assets/minecraft/textures/";
  const urls = [`https://mc.nerothe.com/img/1.21.4/minecraft_${id}.png`, `${base}item/${id}.png`, `${base}block/${id}.png`];
  const img = new Image(); img.alt = "";
  img.onerror = () => urls.length ? img.src = urls.shift() : img.style.visibility = "hidden";
  img.src = urls.shift();
  return img;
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
  items = Object.values(data?.items || {});
  $("lista").replaceChildren(...items.map((it, i) => {
    const li = document.createElement("li"), label = document.createElement("label");
    const box = document.createElement("input"), name = document.createElement("span");
    const extra = document.createElement("small");
    li.className = it.ok ? "done" : "";
    if (!primera) { li.style.animation = "none"; if (it.ok && !previos[i]) li.classList.add("nuevo"); }
    else li.style.animationDelay = i * 30 + "ms";
    box.type = "checkbox"; box.checked = !!it.ok;
    box.onchange = () => marcar(i, box.checked);
    name.textContent = `${it.t} × ${it.n}` + (it.t > 64 ? ` (${Math.floor(it.t / 64)} stacks + ${it.t % 64})` : "");
    extra.textContent = it.ok ? it.por || "" : "";
    name.append(extra); label.append(icono(it), name, box); li.append(label);
    return li;
  }));
  previos = items.map(i => i.ok);
  const hechos = items.filter(i => i.ok).length;
  $("avance").textContent = items.length ? `${hechos} de ${items.length} materiales listos` : "Sube tu lista para empezar.";
  $("barra").value = items.length ? hechos / items.length : 0;
}

async function marcar(i, ok) {
  const cambio = { ok, por: nick() };
  try {
    if (db) await fb.update(fb.ref(db, `sesiones/${code}/items/${i}`), cambio);
    else { Object.assign(items[i], cambio); guardarLocal({ items }); pintar({ items }); }
  } catch { decir("No se pudo guardar. Revisa tu conexión y las reglas de Firebase."); }
}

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
    if (db) await fb.set(fb.ref(db, `sesiones/${code}/items`), nuevos);
    else { guardarLocal({ items: nuevos }); pintar({ items: nuevos }); }
    decir("Lista subida.");
  } catch { decir("No pude cargar ese archivo. Usa el .json o .txt de Litematica."); }
  e.target.value = "";
};

$("copiar").onclick = () => navigator.clipboard.writeText(code)
  .then(() => decir("Código copiado."), () => decir("No se pudo copiar."));
$("salir").onclick = () => {
  stop?.(); stopUsers?.(); stopCon?.();
  if (db) fb.remove(fb.ref(db, `sesiones/${code}/users/${uid}`));
  code = null;
  $("sesion").hidden = true; $("inicio").hidden = false;
};
$("codigo").value = location.hash.slice(1);
