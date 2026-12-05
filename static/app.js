/* Bright piercing — фронтенд прототипа.
   Запись пока заглушка: подставить ссылку YCLIENTS в BOOKING_URL. */

const BOOKING_URL = ""; // ← сюда ссылку из YCLIENTS, когда будет

const state = {
  user: null,
  catalog: null,
  trackers: [],
  tab: "home",
  master: "nika",
  draft: { piercing: null, date: todayISO() },
  route: { name: "home" },
};

let TOKEN = sessionStorage.getItem("bright_token") || "";

/* ---------------------------------------------------------------- утилиты */

const $ = (sel) => document.querySelector(sel);

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function todayISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

const DAY = 86400000;

function fmtDate(ts) {
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" })
    .format(new Date(ts * 1000));
}

function fmtMoney(n) {
  return n.toLocaleString("ru-RU") + " ₽";
}

function relDays(dueAt) {
  const days = Math.round((dueAt * 1000 - Date.now()) / DAY);
  if (days < -1) return { text: `просрочено на ${-days} дн`, overdue: true };
  if (days === -1) return { text: "было вчера", overdue: true };
  if (days === 0) return { text: "сегодня", overdue: true };
  if (days === 1) return { text: "завтра", overdue: false };
  if (days <= 45) return { text: `через ${days} дн`, overdue: false };
  return { text: fmtDate(dueAt), overdue: false };
}

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2400);
}

/* ---------------------------------------------------------------- api */

async function api(path, opts = {}) {
  const res = await fetch("/api" + path, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(TOKEN ? { Authorization: "Bearer " + TOKEN } : {}),
      ...(opts.headers || {}),
    },
  });
  if (res.status === 401) {
    TOKEN = "";
    sessionStorage.removeItem("bright_token");
    throw new Error("unauthorized");
  }
  if (!res.ok) {
    let detail = "Ошибка";
    try { detail = (await res.json()).detail || detail; } catch (_) {}
    throw new Error(detail);
  }
  return res.json();
}

/* ---------------------------------------------------------------- вход */

async function boot() {
  const tg = window.Telegram?.WebApp;
  if (tg) {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.("#120516");
    tg.setBackgroundColor?.("#120516");
  }

  const initData = tg?.initData || "";

  try {
    let auth;
    if (initData) {
      auth = await api("/auth", { method: "POST", body: JSON.stringify({ init_data: initData }) });
    } else {
      auth = await api("/demo", { method: "POST" });
      $("#demo-flag").style.display = "";
    }
    TOKEN = auth.token;
    sessionStorage.setItem("bright_token", TOKEN);
    state.user = auth.user;
  } catch (e) {
    renderFatal(e.message);
    return;
  }

  try {
    const [catalog, trackers] = await Promise.all([api("/catalog"), api("/trackers")]);
    state.catalog = catalog;
    state.trackers = trackers;
  } catch (e) {
    renderFatal(e.message);
    return;
  }

  render();
}

function renderFatal(msg) {
  $("#view").innerHTML = `
    <div class="empty" style="padding-top:80px">
      <div class="empty-mark">✦</div>
      Не удалось открыть приложение.<br>${esc(msg)}
    </div>`;
}

/* ---------------------------------------------------------------- навигация */

const TABS = [
  { key: "home", label: "Главная", icon: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/>' },
  { key: "price", label: "Прайс", icon: '<path d="M4 5h16"/><path d="M4 12h10"/><path d="M4 19h13"/>' },
  { key: "tracker", label: "Трекер", icon: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>' },
  { key: "works", label: "Работы", icon: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l4.5-4 3.5 3 3-2.5 4.5 4"/>' },
  { key: "help", label: "Уход", icon: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.3 2.4c-.6.2-.9.7-.9 1.3v.4"/><circle cx="12" cy="16.6" r=".7" fill="currentColor" stroke="none"/>' },
];

function renderTabbar() {
  $("#tabbar").innerHTML = TABS.map(
    (t) => `<button class="tab ${state.tab === t.key ? "active" : ""}" data-tab="${t.key}">
      <svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">${t.icon}</svg>
      ${t.label}</button>`
  ).join("");
}

function go(tab) {
  state.tab = tab;
  window.scrollTo({ top: 0 });
  render();
}

/* ---------------------------------------------------------------- рендер */

function render() {
  renderTabbar();
  const views = { home: viewHome, price: viewPrice, tracker: viewTracker, works: viewWorks, help: viewHelp };
  const el = $("#view");
  el.innerHTML = (views[state.tab] || viewHome)();
  el.classList.remove("fade-in");
  void el.offsetWidth;
  el.classList.add("fade-in");
  bindView();
}

function greetingName() {
  const n = state.user?.first_name?.trim();
  return n ? esc(n) : "добро пожаловать";
}

/* ——— главная */

function viewHome() {
  const next = nextReminder();
  const name = greetingName();

  return `
  <section class="hero">
    <h1>${name ? name + "," : ""}<br>пусть будет <em>красиво</em></h1>
    <p>Украшение, уход и сроки — всё в одном месте. Без табличек в заметках.</p>
  </section>

  <button class="btn" data-action="book">✦ Записаться</button>

  ${next ? `
  <div class="section-title">ближайшее</div>
  <div class="card" data-action="go-tracker" style="cursor:pointer">
    <div class="tracker-head">
      <div style="flex:1">
        <div class="tracker-name">${esc(next.tracker.piercing_name)}</div>
        <div class="tracker-since">${esc(next.reminder.title)} · ${esc(next.reminder.text)}</div>
      </div>
      <div class="pill">${next.reminder.overdue ? "пора" : "дальше"}</div>
    </div>
  </div>` : ""}

  <div class="section-title">разделы</div>
  <div class="grid-2">
    <button class="tile" data-action="go-price">
      <div class="tile-icon">₽</div>
      <div class="tile-title">Прайс</div>
      <div class="tile-sub">Ника и Наташа — цены и услуги</div>
    </button>
    <button class="tile" data-action="go-tracker">
      <div class="tile-icon">◔</div>
      <div class="tile-title">Трекер</div>
      <div class="tile-sub">${state.trackers.length
        ? `${state.trackers.length} ${plural(state.trackers.length, "прокол", "прокола", "проколов")} на заживлении`
        : "Сроки даунсайза и осмотров"}</div>
    </button>
    <button class="tile" data-action="go-works">
      <div class="tile-icon">◈</div>
      <div class="tile-title">Работы</div>
      <div class="tile-sub">Что уже прокололи в студии</div>
    </button>
    <button class="tile" data-action="go-help">
      <div class="tile-icon">✿</div>
      <div class="tile-title">Уход</div>
      <div class="tile-sub">Первые дни и тревожные признаки</div>
    </button>
  </div>
  `;
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

function nextReminder() {
  let best = null;
  for (const t of state.trackers) {
    for (const r of t.reminders) {
      if (r.done) continue;
      if (!best || r.due_at < best.reminder.due_at) {
        best = { tracker: t, reminder: { ...r, ...relDays(r.due_at) } };
      }
    }
  }
  return best;
}

/* ——— прайс */

function viewPrice() {
  const c = state.catalog;
  const master = c.masters.find((m) => m.key === state.master) || c.masters[0];

  if (state.master === "studio") {
    const list = c.services.studio;
    return `
      ${segs()}
      <div class="master-line"><span>Студия</span><span>${list.length} услуг</span></div>
      <div class="card"><div id="svc-list">${list.map(svcRow).join("")}</div></div>
      ${disclaimer()}`;
  }

  const list = c.services[state.master] || [];
  return `
    ${segs()}
    <div class="master-line"><b>${esc(master.name)}</b><span>${esc(master.role)}</span></div>
    <div class="card"><div id="svc-list">${list.map(svcRow).join("")}</div></div>
    ${disclaimer()}`;
}

function segs() {
  return `<div class="segmented">
    <button class="seg ${state.master === "nika" ? "active" : ""}" data-master="nika">Ника</button>
    <button class="seg ${state.master === "natasha" ? "active" : ""}" data-master="natasha">Наташа</button>
    <button class="seg ${state.master === "studio" ? "active" : ""}" data-master="studio">Студия</button>
  </div>`;
}

function svcRow(s) {
  return `
    <div class="svc" data-svc>
      <div class="svc-row">
        <div>
          <div class="svc-name">${esc(s.name)}</div>
          ${s.short ? `<div class="svc-note">${esc(s.short)}</div>` : ""}
        </div>
        <div class="svc-price">${fmtMoney(s.price)}</div>
      </div>
      ${s.desc ? `<div class="svc-desc">${esc(s.desc)}</div>` : ""}
    </div>`;
}

function disclaimer() {
  return `<div class="disclaimer">
    Цены указаны без учёта украшения — оно подбирается на месте.
    Запись с предоплатой 500 ₽, она входит в стоимость услуги.
  </div>`;
}

/* ——— трекер */

function viewTracker() {
  if (!state.trackers.length) {
    return `
      <section class="hero"><h1>Трекер<br><em>заживления</em></h1>
      <p>Отметьте прокол — приложение подскажет, когда прийти на даунсайз и осмотр.</p></section>
      <button class="btn" data-action="add">✦ Добавить прокол</button>
      <div class="empty" style="padding-top:34px">
        <div class="empty-mark">◔</div>
        Пока пусто. Добавьте первый прокол —<br>даже если он сделан не в Bright.
      </div>`;
  }

  return `
    <section class="hero"><h1>Заживление</h1>
    <p>${state.trackers.length} ${plural(state.trackers.length, "прокол", "прокола", "проколов")} на сопровождении</p></section>
    ${state.trackers.map(trackerCard).join("")}
    <div style="margin-top:16px">
      <button class="btn ghost" data-action="add">+ Добавить прокол</button>
    </div>
    <div class="disclaimer">
      Сроки — ориентировочные, их подтверждают мастера студии.
      Если прокол краснеет, отекает или болит — напишите нам, не ждите даты.
    </div>`;
}

function trackerCard(t) {
  const heal = (state.catalog.piercings.find((p) => p.key === t.piercing) || {}).heal_days || 180;
  const elapsed = Math.max(0, (Date.now() / 1000 - t.started_at) / 86400);
  const pct = Math.min(100, Math.round((elapsed / heal) * 100));
  const circ = 2 * Math.PI * 22;
  const off = circ * (1 - pct / 100);

  return `
    <div class="card tracker">
      <div class="tracker-head">
        <div class="ring">
          <svg viewBox="0 0 54 54">
            <circle cx="27" cy="27" r="22" stroke="rgba(200,155,232,.16)" stroke-width="3" fill="none"/>
            <circle cx="27" cy="27" r="22" stroke="url(#g)" stroke-width="3" fill="none"
              stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${off}"/>
            <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#8B3FC4"/><stop offset="1" stop-color="#B662E8"/>
            </linearGradient></defs>
          </svg>
          <div class="ring-val">${pct}%</div>
        </div>
        <div style="flex:1">
          <div class="tracker-name">${esc(t.piercing_name)}</div>
          <div class="tracker-since">проколот ${fmtDate(t.started_at)}</div>
        </div>
        <button class="btn ghost small" data-del="${t.id}">✕</button>
      </div>
      <div class="steps">
        ${t.reminders.map((r) => {
          const rel = relDays(r.due_at);
          return `<div class="step ${r.done ? "done" : ""}" data-check="${t.id}|${r.key}">
            <div class="check">${r.done ? "✓" : ""}</div>
            <div class="step-body">
              <div class="step-title">${esc(r.title)}</div>
              <div class="step-when ${rel.overdue && !r.done ? "overdue" : ""}">${esc(rel.text)}</div>
              <div class="step-hint">${esc(r.hint)}</div>
            </div>
          </div>`;
        }).join("")}
      </div>
    </div>`;
}

/* ——— работы */

function viewWorks() {
  const items = ["Мочка", "Хеликс", "Септум", "Пупок", "Язык", "Губа",
                 "Микродермал", "Сосок", "Витрина", "Анодирование"];
  return `
    <section class="hero"><h1>Работы</h1>
    <p>Фото из студии — загрузим, как только будут оригиналы в хорошем качестве.</p></section>
    <div class="gallery">
      ${items.map((i) => `<div class="shot">${i}</div>`).join("")}
    </div>
    <div class="disclaimer">
      Пока это заглушки. Со скринов фото не годятся — 480 px будут мыльными на экране телефона.
    </div>`;
}

/* ——— уход */

const FAQ = [
  ["Как ухаживать в первые дни",
   "Промывайте физраствором 2 раза в день, сушите бумажной салфеткой, не трогайте руками. Украшение не крутите и не снимайте до разрешения мастера."],
  ["Что нельзя делать",
   "Бассейн, баня, открытый водоём — первые 4–6 недель. Нельзя спать на проколе, тереть его полотенцем и использовать спирт или перекись."],
  ["Когда нужен даунсайз",
   "Когда спадёт отёк — обычно через 6–8 недель. Мастер поставит штангу короче: длинная цепляется, провоцирует наклон канала и шишки."],
  ["Это нормально, что немного кровило",
   "Первые 2–3 дня — да. Если кровь идёт дольше или появляется гной с запахом — напишите мастеру."],
  ["Тревожные признаки",
   "Сильная пульсирующая боль, жар, горячая на ощупь кожа, отёк, который растёт, а не спадает. В этом случае не ждите планового визита."],
  ["Препараты и анализы",
   "Скажите мастеру о беременности, антикоагулянтах, диабете и кожных заболеваниях — это влияет на заживление и на выбор места прокола."],
];

function viewHelp() {
  return `
    <section class="hero"><h1>Уход</h1>
    <p>Коротко о главном. Полные памятки выдаём после прокола.</p></section>
    <div class="card">
      ${FAQ.map(([q, a]) => `
        <div class="qa" data-qa>
          <div class="qa-q">${q}<span>+</span></div>
          <div class="qa-a">${a}</div>
        </div>`).join("")}
    </div>
    <div class="disclaimer">
      Тексты согласуют мастера студии. Это не заменяет консультацию врача.
    </div>`;
}

/* ---------------------------------------------------------------- события */

function bindView() {
  // таббар
  document.querySelectorAll("[data-tab]").forEach((b) =>
    b.onclick = () => go(b.dataset.tab));

  // кнопки-действия
  document.querySelectorAll("[data-action]").forEach((b) => {
    b.onclick = () => {
      const a = b.dataset.action;
      if (a === "book") openBooking();
      if (a === "add") openAdd();
      if (a === "go-price") go("price");
      if (a === "go-tracker") go("tracker");
      if (a === "go-works") go("works");
      if (a === "go-help") go("help");
    };
  });

  // мастер
  document.querySelectorAll("[data-master]").forEach((b) =>
    b.onclick = () => { state.master = b.dataset.master; render(); });

  // раскрытие услуги
  document.querySelectorAll("[data-svc]").forEach((el) =>
    el.onclick = () => el.classList.toggle("open"));

  // справка
  document.querySelectorAll("[data-qa]").forEach((el) =>
    el.querySelector(".qa-q").onclick = () => el.classList.toggle("open"));

  // отметка шага
  document.querySelectorAll("[data-check]").forEach((el) => {
    el.onclick = async (e) => {
      if (e.target.closest("[data-del]")) return;
      const [id, key] = el.dataset.check.split("|");
      const tracker = state.trackers.find((t) => t.id == id);
      const step = tracker.reminders.find((r) => r.key === key);
      const next = !step.done;
      step.done = next;
      el.classList.toggle("done", next);
      el.querySelector(".check").textContent = next ? "✓" : "";
      try {
        await api(`/trackers/${id}/check`, {
          method: "POST",
          body: JSON.stringify({ reminder: key, done: next }),
        });
      } catch (err) {
        step.done = !next;
        render();
        toast("Не сохранилось");
      }
    };
  });

  // удалить
  document.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();
      const id = b.dataset.del;
      if (!confirm("Удалить трекер? Напоминания по нему пропадут.")) return;
      try {
        await api(`/trackers/${id}`, { method: "DELETE" });
        state.trackers = state.trackers.filter((t) => t.id != id);
        render();
        toast("Удалено");
      } catch (_) { toast("Не получилось"); }
    };
  });
}

/* ---------------------------------------------------------------- запись (заглушка) */

function openBooking() {
  if (BOOKING_URL) {
    const tg = window.Telegram?.WebApp;
    if (tg?.openLink) tg.openLink(BOOKING_URL);
    else window.open(BOOKING_URL, "_blank");
    return;
  }

  sheet(`
    <h2>Запись</h2>
    <p>Онлайн-запись подключим на следующем шаге — она ведёт в календарь студии.
    Пока можно написать мастеру напрямую: он подберёт время и украшение.</p>
    <button class="btn" data-close>Понятно</button>
  `);
}

/* ---------------------------------------------------------------- добавление трекера */

function openAdd() {
  state.draft = { piercing: null, date: todayISO() };
  const list = state.catalog.piercings;

  sheet(`
    <h2>Новый прокол</h2>
    <p>Что прокололи и когда? Дата нужна, чтобы правильно посчитать сроки.</p>

    <div class="field">
      <label class="label">Тип прокола</label>
      <div class="chips" id="pierce-chips">
        ${list.map((p) => `<button class="chip" data-p="${p.key}">${esc(p.name)}</button>`).join("")}
      </div>
    </div>

    <div class="field">
      <label class="label">Дата прокола</label>
      <input type="date" id="date-input" value="${state.draft.date}" max="${todayISO()}">
    </div>

    <button class="btn" id="save-tracker">Добавить</button>
  `);

  document.querySelectorAll("[data-p]").forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll("[data-p]").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.draft.piercing = b.dataset.p;
    };
  });

  $("#save-tracker").onclick = async () => {
    if (!state.draft.piercing) return toast("Выберите тип прокола");
    const d = $("#date-input").value;
    const started = Math.floor(new Date(d + "T12:00:00").getTime() / 1000);
    try {
      await api("/trackers", {
        method: "POST",
        body: JSON.stringify({ piercing: state.draft.piercing, started_at: started }),
      });
      state.trackers = await api("/trackers");
      closeSheet();
      state.tab = "tracker";
      render();
      toast("Добавили — напоминания готовы");
    } catch (e) {
      toast(e.message);
    }
  };
}

/* ---------------------------------------------------------------- шторка */

function sheet(html) {
  const layer = $("#layer");
  layer.innerHTML = `<div class="sheet-backdrop"><div class="sheet">${html}</div></div>`;
  layer.querySelector(".sheet-backdrop").onclick = (e) => {
    if (e.target.classList.contains("sheet-backdrop")) closeSheet();
  };
  layer.querySelectorAll("[data-close]").forEach((b) => b.onclick = closeSheet);
}

function closeSheet() { $("#layer").innerHTML = ""; }

/* ---------------------------------------------------------------- старт */

boot();
