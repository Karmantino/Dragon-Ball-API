const API = "https://dragonball-api.com/api/characters";
const K_USERS = "db_wiki_users";
const K_CHARS = "db_wiki_characters_v3";
const IMG_DEFAULT = "https://dragonball-api.com/characters/goku_normal.png";

const $ = (id) => document.getElementById(id);
const leerLS = (k, def) => JSON.parse(localStorage.getItem(k) || JSON.stringify(def));
const guardarLS = (k, val) => localStorage.setItem(k, JSON.stringify(val));
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

function alerta(msg, tipo = "info") {
  $("alertContainer").innerHTML = `<div class="alert alert-${tipo} alert-dismissible fade show" role="alert">
    ${esc(msg)}<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>
  </div>`;
}

// Inicializar cuentas por defecto si no existen
if (!localStorage.getItem(K_USERS)) {
  guardarLS(K_USERS, [
    { username: "admin", password: "1234", role: "admin" },
    { username: "usuario", password: "1234", role: "user" }
  ]);
}
localStorage.removeItem("db_wiki_characters");
localStorage.removeItem("db_wiki_characters_all");

// ============================================================
// 1. PÁGINA DE LOGIN
// ============================================================
const loginForm = $("loginForm");
if (loginForm) {
  if (sessionStorage.getItem("usuario")) window.location.replace("index.html");

  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const u = $("loginUsername").value.trim();
    const p = $("loginPassword").value.trim();
    const encontrado = leerLS(K_USERS, []).find((x) => x.username === u && x.password === p);

    if (!encontrado) return alerta("Usuario o contraseña incorrectos.", "danger");

    sessionStorage.setItem("usuario", encontrado.username);
    sessionStorage.setItem("rol", encontrado.role);
    window.location.href = "index.html";
  });
}

// ============================================================
// 2. PÁGINA PRINCIPAL
// ============================================================
if ($("appSection")) {
  iniciarApp();
}

function iniciarApp() {
  const usuario = sessionStorage.getItem("usuario");
  const rol = sessionStorage.getItem("rol");
  if (!usuario || !rol) return window.location.replace("login.html");

  const esAdmin = () => sessionStorage.getItem("rol") === "admin";
  const detailModal = new bootstrap.Modal($("detailModal"));
  const charModal = new bootstrap.Modal($("characterModal"));
  const addApiModal = new bootstrap.Modal($("addApiModal"));
  let cacheApi = [];

  // Mostrar interfaz según rol
  $("appSection").classList.remove("d-none");
  $("navLinks").classList.remove("d-none");
  $("sessionInfo").classList.replace("d-none", "d-flex");
  $("sessionUsername").textContent = usuario;
  $("sessionRoleBadge").textContent = esAdmin() ? "Administrador" : "Usuario final";
  $("sessionRoleBadge").className = `badge ms-1 ${esAdmin() ? "text-bg-warning" : "text-bg-info"}`;
  if (esAdmin()) {
    $("navUsersItem").classList.remove("d-none");
    $("adminWikiActions").classList.replace("d-none", "d-flex");
  }

  $("btnLogout").addEventListener("click", () => {
    sessionStorage.clear();
    window.location.href = "login.html";
  });

  // Navegación entre vistas
  document.querySelectorAll("#navLinks [data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const vista = btn.dataset.view === "users" && !esAdmin() ? "wiki" : btn.dataset.view;
      $("viewWiki").classList.toggle("d-none", vista !== "wiki");
      $("viewUsers").classList.toggle("d-none", vista !== "users");
      document.querySelectorAll("#navLinks [data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === vista));
      if (vista === "users") renderUsuarios();
    });
  });

  // Obtener todos los personajes directamente desde Dragon Ball API
  async function obtenerCatalogoApi() {
    let url = `${API}?limit=100`, lista = [];
    while (url) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const datos = await res.json();
      lista.push(...(datos.items || []));
      url = datos.links?.next || "";
    }
    cacheApi = lista.map((c) => ({
      id: String(c.id), name: c.name, ki: c.ki || "Desconocido", maxKi: c.maxKi || "Desconocido",
      race: c.race || "Desconocida", gender: c.gender || "Unknown",
      affiliation: c.affiliation || "Sin afiliación", description: c.description || "Sin descripción.",
      image: c.image || IMG_DEFAULT, fromApi: true
    }));
    return cacheApi;
  }

  async function cargarPersonajes() {
    const guardados = leerLS(K_CHARS, []).filter((c) => c.fromApi);
    if (guardados.length > 0) {
      guardarLS(K_CHARS, guardados);
      llenarRazas();
      return renderPersonajes();
    }
    $("loadingSpinner").classList.remove("d-none");
    try {
      const lista = await obtenerCatalogoApi();
      guardarLS(K_CHARS, lista);
      llenarRazas();
      renderPersonajes();
    } catch (error) {
      $("charactersGrid").innerHTML = "<p class='text-danger'>Error al conectar con la API.</p>";
      console.error(error);
    } finally {
      $("loadingSpinner").classList.add("d-none");
    }
  }

  function llenarRazas() {
    const sel = $("raceFilter"), actual = sel.value;
    const razas = [...new Set(leerLS(K_CHARS, []).map((c) => c.race).filter(Boolean))].sort();
    sel.innerHTML = `<option value="">Todos</option>` + razas.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join("");
    if (razas.includes(actual)) sel.value = actual;
  }

  function renderPersonajes() {
    const texto = $("searchInput").value.trim().toLowerCase();
    const raza = $("raceFilter").value;
    const todos = leerLS(K_CHARS, []);
    const filtrados = todos.filter((c) => c.name.toLowerCase().includes(texto) && (!raza || c.race === raza));

    $("charactersCount").textContent = `${filtrados.length} / ${todos.length}`;
    $("charactersGrid").innerHTML = filtrados.length ? filtrados.map((c) => `
      <div class="col">
        <article class="card h-100 shadow-sm border-0 character-card">
          <div class="character-card-img-wrap">
            <img src="${esc(c.image)}" alt="${esc(c.name)}" class="character-card-img" loading="lazy" onerror="this.src='${IMG_DEFAULT}'">
          </div>
          <div class="card-body d-flex flex-column">
            <h2 class="h5 card-title fw-bold mb-2">${esc(c.name)}</h2>
            <p class="small mb-2">
              <span class="badge text-bg-secondary me-1">${esc(c.race)}</span>
              <span class="badge text-bg-light text-dark border">${esc(c.affiliation)}</span>
            </p>
            <p class="small mb-3"><strong>Ki:</strong> ${esc(c.ki)}<br><strong>Ki Máx:</strong> ${esc(c.maxKi)}</p>
            <div class="mt-auto d-flex gap-2">
              <button type="button" class="btn btn-dark btn-sm flex-grow-1" data-action="detail" data-id="${esc(c.id)}">Ver ficha</button>
              ${esAdmin() ? `
                <button type="button" class="btn btn-outline-primary btn-sm" data-action="edit" data-id="${esc(c.id)}" aria-label="Editar"><i class="bi bi-pencil"></i></button>
                <button type="button" class="btn btn-outline-danger btn-sm" data-action="delete" data-id="${esc(c.id)}" aria-label="Eliminar"><i class="bi bi-trash"></i></button>
              ` : ""}
            </div>
          </div>
        </article>
      </div>`).join("") : `<div class="col-12"><div class="alert alert-light border text-center">No se encontraron personajes.</div></div>`;
  }

  // Filtros en tiempo real
  $("searchInput").addEventListener("input", renderPersonajes);
  $("raceFilter").addEventListener("change", () => {
    if ($("raceFilter").value === "") $("searchInput").value = "";
    renderPersonajes();
  });

  // Ficha detallada
  async function verFicha(id) {
    const c = leerLS(K_CHARS, []).find((x) => x.id === String(id));
    if (!c) return;
    $("detailModalTitle").textContent = `${c.name} - Ficha Wikipedia`;
    $("detailModalBody").innerHTML = `<div class="text-center py-4"><div class="spinner-border text-warning"></div></div>`;
    detailModal.show();

    let planeta = null, trans = [];
    if (c.fromApi) {
      try {
        const res = await fetch(`${API}/${encodeURIComponent(c.id)}`);
        if (res.ok) {
          const full = await res.json();
          planeta = full.originPlanet;
          trans = full.transformations || [];
        }
      } catch (e) { console.error(e); }
    }

    $("detailModalBody").innerHTML = `
      <div class="row g-3 align-items-center">
        <div class="col-md-4 text-center bg-light rounded p-3">
          <img src="${esc(c.image)}" alt="${esc(c.name)}" class="img-fluid detail-img" onerror="this.src='${IMG_DEFAULT}'">
        </div>
        <div class="col-md-8">
          <h3 class="h4 fw-bold">${esc(c.name)}</h3>
          <p class="small mb-2"><strong>Raza:</strong> ${esc(c.race)} &bull; <strong>Género:</strong> ${esc(c.gender)}<br>
          <strong>Ki:</strong> ${esc(c.ki)} &bull; <strong>Ki Máx:</strong> ${esc(c.maxKi)}<br>
          <strong>Afiliación:</strong> ${esc(c.affiliation)}${planeta ? ` &bull; <strong>Planeta:</strong> ${esc(planeta.name)}` : ""}</p>
          <p class="small mb-0">${esc(c.description)}</p>
        </div>
      </div>
      ${trans.length ? `<hr><h4 class="h6 fw-bold">Transformaciones (${trans.length})</h4>
        <div class="row row-cols-2 row-cols-sm-3 g-2">${trans.map((t) => `
          <div class="col"><div class="border rounded p-2 text-center bg-light h-100">
            <img src="${esc(t.image)}" alt="${esc(t.name)}" style="height:75px;object-fit:contain">
            <div class="small fw-semibold">${esc(t.name)}</div>
          </div></div>`).join("")}</div>` : ""}`;
  }

  // CRUD de personajes
  $("charactersGrid").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === "detail") verFicha(id);
    if (action === "edit" && esAdmin()) {
      const c = leerLS(K_CHARS, []).find((x) => x.id === id);
      if (!c) return;
      $("charId").value = c.id;
      $("charName").value = c.name;
      $("charRace").value = c.race;
      $("charKi").value = c.ki;
      $("charDescription").value = c.description;
      $("characterModalTitle").textContent = `Editar: ${c.name}`;
      charModal.show();
    }
    if (action === "delete" && esAdmin() && confirm("¿Eliminar este personaje?")) {
      guardarLS(K_CHARS, leerLS(K_CHARS, []).filter((x) => x.id !== id));
      llenarRazas(); renderPersonajes();
      alerta("Personaje eliminado.", "warning");
    }
  });

  $("btnNewCharacter").addEventListener("click", async () => {
    if (!esAdmin()) return;
    $("apiCharSelect").innerHTML = `<option value="">Cargando API...</option>`;
    $("btnSaveApiChar").disabled = true;
    addApiModal.show();
    try {
      const apiLista = cacheApi.length ? cacheApi : await obtenerCatalogoApi();
      const idsActuales = new Set(leerLS(K_CHARS, []).map((c) => c.id));
      const disponibles = apiLista.filter((c) => !idsActuales.has(c.id));
      if (!disponibles.length) {
        $("apiAddMsg").textContent = "Todos los personajes de Dragon Ball API ya están en la lista. Elimina alguno si deseas volver a agregarlo.";
        $("apiCharSelect").innerHTML = `<option value="">Sin personajes pendientes</option>`;
        return;
      }
      $("apiAddMsg").textContent = "Selecciona un personaje oficial de Dragon Ball API:";
      $("apiCharSelect").innerHTML = disponibles.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${esc(c.race)})</option>`).join("");
      $("btnSaveApiChar").disabled = false;
    } catch {
      $("apiAddMsg").textContent = "No se pudo consultar la API de Dragon Ball.";
    }
  });

  $("addApiForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!esAdmin()) return;
    const elegido = cacheApi.find((c) => c.id === $("apiCharSelect").value);
    if (!elegido) return alerta("Solo puedes agregar personajes de la Dragon Ball API.", "warning");
    const lista = leerLS(K_CHARS, []);
    if (!lista.some((c) => c.id === elegido.id)) guardarLS(K_CHARS, [elegido, ...lista]);
    addApiModal.hide(); llenarRazas(); renderPersonajes();
    alerta(`"${elegido.name}" agregado desde la Dragon Ball API.`, "success");
  });

  $("characterForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!esAdmin()) return;
    const id = $("charId").value;
    if (!id) return;
    const data = {
      name: $("charName").value.trim(),
      race: $("charRace").value.trim(),
      ki: $("charKi").value.trim() || "Desconocido",
      description: $("charDescription").value.trim()
    };
    guardarLS(K_CHARS, leerLS(K_CHARS, []).map((c) => (c.id === id ? { ...c, ...data } : c)));
    charModal.hide(); llenarRazas(); renderPersonajes();
    alerta("Personaje actualizado correctamente.", "success");
  });

  // Gestión de usuarios
  function renderUsuarios() {
    if (!esAdmin()) return;
    $("usersTableBody").innerHTML = leerLS(K_USERS, []).map((u) => `
      <tr>
        <td class="fw-semibold">${esc(u.username)}</td>
        <td><span class="badge ${u.role === "admin" ? "text-bg-warning" : "text-bg-info"}">${u.role === "admin" ? "Administrador" : "Usuario final"}</span></td>
        <td class="text-end">${u.username === usuario ? `<span class="text-muted small">Sesión actual</span>`
          : `<button type="button" class="btn btn-outline-danger btn-sm" data-del="${esc(u.username)}">Eliminar</button>`}</td>
      </tr>`).join("");
  }

  $("userForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!esAdmin()) return;
    const username = $("newUsername").value.trim(), password = $("newPassword").value.trim(), role = $("newRole").value;
    const users = leerLS(K_USERS, []);
    if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) return alerta("Ese usuario ya existe.", "warning");
    users.push({ username, password, role });
    guardarLS(K_USERS, users); $("userForm").reset(); renderUsuarios();
    alerta("Usuario registrado.", "success");
  });

  $("usersTableBody").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-del]");
    if (!btn || !esAdmin() || btn.dataset.del === usuario) return;
    guardarLS(K_USERS, leerLS(K_USERS, []).filter((u) => u.username !== btn.dataset.del));
    renderUsuarios(); alerta("Usuario eliminado.", "info");
  });

  cargarPersonajes();
}
