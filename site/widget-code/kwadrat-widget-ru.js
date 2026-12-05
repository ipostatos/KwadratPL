// ===========================================================================
// Kwadrat PL — виджет для Scriptable (iOS). Настоящий виджет на домашнем экране
// без App Store и Apple Developer. Данные берёт с нашего сервера по личному
// виджет-токену (команда /widget в @KwadratPLBot).
//
// Установка:
//   1. Поставьте бесплатное приложение Scriptable из App Store.
//   2. Новый скрипт → вставьте весь этот файл.
//   3. Нажмите ▶ — скрипт попросит токен (получить: /widget в боте).
//      Токен хранится в Связке ключей iPhone, не в тексте скрипта.
//   4. Домашний экран → виджет Scriptable (small или medium) → этот скрипт.
// Поддерживает small, medium, large и экран блокировки. Тап открывает бота.
// Код намеренно без логического «или»: при вставке через некоторые
// мессенджеры этот символ теряется и скрипт перестаёт запускаться.
// ===========================================================================

const STATE_URL = "https://kwadratpl-46-224-220-94.sslip.io/api/widget/state";
const BOT_URL = "https://t.me/KwadratPLBot";
const KEY = "kwadratpl.widget.token";
const REFRESH_MINUTES = 15;

const T = {
  askTitle: "Токен виджета",
  askText: "Вставьте токен, который прислал бот по команде /widget.",
  askNew: "Токен не подошёл. Вставьте новый из /widget в боте.",
  save: "Сохранить",
  cancel: "Отмена",
  noToken: "Откройте скрипт в Scriptable и вставьте токен из /widget.",
  badToken: "Токен устарел. Откройте скрипт и вставьте новый из /widget.",
  offline: "Нет связи с сервером. Нажмите, чтобы открыть бота.",
  matching: "подходящих",
  fresh: " новых за сутки",
  empty: "Нет подходящих объявлений. Настройте подписку в боте.",
  updated: "обновлено ",
  error: "ошибка",
};

const BG = new Color("#17212b");
const ACCENT = new Color("#3aaee0");
const WHITE = new Color("#e7edf3");
const MUTED = new Color("#93a4b4");

// ── токен: Связка ключей, не текст скрипта (скрипты Scriptable лежат в iCloud) ──
function savedToken() {
  return Keychain.contains(KEY) ? Keychain.get(KEY).trim() : "";
}

async function askToken(text) {
  const a = new Alert();
  a.title = T.askTitle;
  a.message = text;
  a.addTextField("", "");
  a.addAction(T.save);
  a.addCancelAction(T.cancel);
  if ((await a.presentAlert()) === -1) return "";
  const tok = a.textFieldValue(0).trim();
  if (tok) Keychain.set(KEY, tok);
  return tok;
}

// ── данные ──
async function load(token) {
  if (!token) return { error: "no_token" };
  try {
    const req = new Request(STATE_URL);
    req.headers = { Authorization: "Bearer " + token };
    req.timeoutInterval = 12;
    const data = await req.loadJSON();
    const code = req.response ? req.response.statusCode : 0;
    if (code === 401) return { error: "bad_token" };
    if (code !== 200) return { error: "offline" };
    if (!data) return { error: "offline" };
    if (typeof data.matchingListings !== "number") return { error: "offline" };
    return {
      matching: count(data.matchingListings),
      fresh: count(data.newMatching),
      updatedAt: typeof data.lastUpdatedAt === "string" ? data.lastUpdatedAt : "",
      listings: Array.isArray(data.topListings) ? data.topListings : [],
    };
  } catch (e) {
    return { error: "offline" };
  }
}

function count(v) {
  const n = Math.round(Number(v));
  return isFinite(n) && n > 0 ? n : 0;
}

function zl(v) {
  const n = Math.round(Number(v));
  if (!isFinite(n)) return "—";
  if (n <= 0) return "—";
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " zł";
}

function hhmm(iso) {
  const d = new Date(iso);
  if (!iso) return "";
  if (isNaN(d.getTime())) return "";
  const f = new DateFormatter();
  f.dateFormat = "HH:mm";   // местное время телефона, а не UTC сервера
  return f.string(d);
}

function text(v) {
  return typeof v === "string" ? v.trim() : "";
}

// ── вид ──
function build(s) {
  const w = new ListWidget();
  const fam = config.widgetFamily ? config.widgetFamily : "medium";
  const lock = fam.indexOf("accessory") === 0;
  w.url = BOT_URL;   // бот с кнопкой Mini App: веб-версия вне Telegram без подписок
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60 * 1000);
  if (!lock) {
    w.backgroundColor = BG;
    w.setPadding(14, 14, 14, 14);
  }

  if (s.error) {
    if (fam === "accessoryCircular") {
      const q = w.addText("!");
      q.font = Font.heavySystemFont(18);
      q.centerAlignText();
      return w;
    }
    if (lock) {
      w.addText("KWADRAT · " + T.error);
      return w;
    }
    const b = w.addText("KWADRAT");
    b.textColor = ACCENT;
    b.font = Font.heavySystemFont(13);
    w.addSpacer(4);
    let msg = T.offline;
    if (s.error === "no_token") msg = T.noToken;
    if (s.error === "bad_token") msg = T.badToken;
    const e = w.addText(msg);
    e.textColor = MUTED;
    e.font = Font.systemFont(11);
    e.lineLimit = 3;
    return w;
  }

  if (fam === "accessoryCircular") {
    const c = w.addText(String(s.matching));
    c.font = Font.heavySystemFont(18);
    c.centerAlignText();
    return w;
  }
  if (fam === "accessoryInline") {
    w.addText("KWADRAT · " + s.matching + " (+" + s.fresh + ")");
    return w;
  }
  if (lock) {
    const t = w.addText("KWADRAT · " + s.matching);
    t.font = Font.boldSystemFont(13);
    t.lineLimit = 1;
    const sub = w.addText("+" + s.fresh + T.fresh);
    sub.font = Font.systemFont(12);
    sub.lineLimit = 1;
    return w;
  }

  const head = w.addStack();
  head.centerAlignContent();
  const brand = head.addText("KWADRAT");
  brand.textColor = ACCENT;
  brand.font = Font.heavySystemFont(13);
  head.addSpacer();
  const num = head.addText(String(s.matching));
  num.textColor = WHITE;
  num.font = Font.heavySystemFont(17);

  w.addSpacer(2);
  const sub = w.addText(T.matching + " · " + s.fresh + T.fresh);
  sub.textColor = MUTED;
  sub.font = Font.systemFont(10);
  sub.lineLimit = 1;

  if (fam !== "small") {
    w.addSpacer(9);
    const list = s.listings.slice(0, fam === "large" ? 6 : 3);
    if (list.length === 0) {
      const e = w.addText(T.empty);
      e.textColor = MUTED;
      e.font = Font.systemFont(11);
      e.lineLimit = 2;
    }
    list.forEach(function (l, i) {
      if (i > 0) w.addSpacer(4);
      const row = w.addStack();
      row.centerAlignContent();
      const p = row.addText(zl(l ? l.price : null));
      p.textColor = WHITE;
      p.font = Font.mediumSystemFont(12);
      p.lineLimit = 1;
      row.addSpacer(8);
      const place = l ? (text(l.district) ? text(l.district) : text(l.city)) : "";
      const d = row.addText(place ? place : "—");
      d.textColor = MUTED;
      d.font = Font.systemFont(12);
      d.lineLimit = 1;
    });
  }

  w.addSpacer();
  const upd = hhmm(s.updatedAt);
  const foot = w.addText(upd ? T.updated + upd : "Kwadrat PL");
  foot.textColor = MUTED;
  foot.font = Font.systemFont(9);
  return w;
}

// ── запуск: в приложении можно спросить токен, в виджете — только показать ──
let token = savedToken();
if (!token && !config.runsInWidget) token = await askToken(T.askText);
let state = await load(token);
if (state.error === "bad_token" && !config.runsInWidget) {
  token = await askToken(T.askNew);
  state = await load(token);
}
const widget = build(state);
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();
