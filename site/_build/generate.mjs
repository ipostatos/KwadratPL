// ===========================================================================
// Генератор промо-лендинга Kwadrat PL — статический, 4 языка, single source.
// Названия городов и иконки берутся из ../../webapp (тот же источник, что бот).
// Запуск: node site/_build/generate.mjs  →  пишет site/index.html, site/pl|ua|en,
// robots.txt, sitemap.xml. Контент правится здесь, потом перегенерировать.
// ===========================================================================
import { writeFileSync, mkdirSync, readFileSync, cpSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const KW = require("../../webapp/i18n.dict.js");
const Icons = require("../../webapp/icons.js");
const CITY = KW.CITY_NAMES;

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..");
// код виджета берём из единого источника — repo/widget/kwadrat-widget.js
const WIDGET_CODE = readFileSync(join(__dirname, "..", "..", "widget", "kwadrat-widget.js"), "utf8");
const SHOTS_VER = "2";   // bump при замене скриншотов (immutable-кэш)
const BUILD_DATE = new Date().toISOString().slice(0, 10); // дата генерации = дата деплоя

// ── цены по городам: сводка из бота (GET /api/stats/cities, только медианы) ──
// При сборке берём свежую; нет сети / API лежит — последний снимок из
// city-stats.json (в git), чтобы сборка в CI не падала и цены не пропадали.
const STATS_URL = process.env.KW_STATS_URL || "https://kwadratpl-46-224-220-94.sslip.io/api/stats/cities";
const STATS_SNAPSHOT = join(__dirname, "city-stats.json");
const CITY_STATS = await (async () => {
  try {
    const r = await fetch(STATS_URL, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const d = await r.json();
    if (!d || !d.cities || !Object.keys(d.cities).length) throw new Error("пустая сводка");
    writeFileSync(STATS_SNAPSHOT, JSON.stringify(d, null, 1) + "\n");
    console.log("цены: свежая сводка от", d.generated_at);
    return d;
  } catch (e) {
    if (existsSync(STATS_SNAPSHOT)) {
      const d = JSON.parse(readFileSync(STATS_SNAPSHOT, "utf8"));
      console.log("цены: API недоступен (" + e.message + "), беру снимок от", d.generated_at);
      return d;
    }
    console.log("цены: нет ни API, ни снимка — блок цен не выводим");
    return { cities: {} };
  }
})();
const STATS_DATE = CITY_STATS.generated_at ? String(CITY_STATS.generated_at).slice(0, 10) : null;
const STATS_DATE_H = STATS_DATE ? STATS_DATE.split("-").reverse().join(".") : null; // 05.12.2026
// дата первой публикации раздела «Полезное» в webapp (2026-07-13) — гайды на сайте
// зеркалят тот же контент, отдельного трекинга per-гайд создания нет
const GUIDE_PUBLISHED = "2026-07-13";
// подпись "обновлено" под заголовком гайда — freshness-сигнал для читателя и AI-краулеров
const UPDATED_LABEL = { ru: "Обновлено", ua: "Оновлено", by: "Абноўлена", pl: "Zaktualizowano", en: "Updated" };

// локализация юзер-видимых строк виджет-кода (исходник widget/ остаётся RU)
// локализация юзер-видимых строк виджет-кода (исходник widget/ остаётся RU).
// Порядок важен: длинные строки раньше коротких («подходящих» входит в «Нет подходящих…»).
// Значения — кавычки в строках JS-исходника: заменяем с кавычками, чтобы не задеть комментарии.
const WIDGET_STR = {
  ru: null, // как в исходнике
  ua: {
    "\"Токен виджета\"": "\"Токен віджета\"",
    "\"Вставьте токен, который прислал бот по команде /widget.\"": "\"Вставте токен, який надіслав бот за командою /widget.\"",
    "\"Токен не подошёл. Вставьте новый из /widget в боте.\"": "\"Токен не підійшов. Вставте новий з /widget у боті.\"",
    "\"Сохранить\"": "\"Зберегти\"",
    "\"Отмена\"": "\"Скасувати\"",
    "\"Откройте скрипт в Scriptable и вставьте токен из /widget.\"": "\"Відкрийте скрипт у Scriptable і вставте токен з /widget.\"",
    "\"Токен устарел. Откройте скрипт и вставьте новый из /widget.\"": "\"Токен застарів. Відкрийте скрипт і вставте новий з /widget.\"",
    "\"Нет связи с сервером. Нажмите, чтобы открыть бота.\"": "\"Немає зв'язку з сервером. Натисніть, щоб відкрити бота.\"",
    "\"Нет подходящих объявлений. Настройте подписку в боте.\"": "\"Немає відповідних оголошень. Налаштуйте підписку в боті.\"",
    "\"подходящих\"": "\"відповідних\"",
    "\" новых за сутки\"": "\" нових за добу\"",
    "\"обновлено \"": "\"оновлено \"",
    "\"ошибка\"": "\"помилка\"",
  },
  by: {
    "\"Токен виджета\"": "\"Токен віджэта\"",
    "\"Вставьте токен, который прислал бот по команде /widget.\"": "\"Устаўце токен, які даслаў бот па камандзе /widget.\"",
    "\"Токен не подошёл. Вставьте новый из /widget в боте.\"": "\"Токен не падышоў. Устаўце новы з /widget у боце.\"",
    "\"Сохранить\"": "\"Захаваць\"",
    "\"Отмена\"": "\"Адмена\"",
    "\"Откройте скрипт в Scriptable и вставьте токен из /widget.\"": "\"Адкрыйце скрыпт у Scriptable і ўстаўце токен з /widget.\"",
    "\"Токен устарел. Откройте скрипт и вставьте новый из /widget.\"": "\"Токен састарэў. Адкрыйце скрыпт і ўстаўце новы з /widget.\"",
    "\"Нет связи с сервером. Нажмите, чтобы открыть бота.\"": "\"Няма сувязі з серверам. Націсніце, каб адкрыць бота.\"",
    "\"Нет подходящих объявлений. Настройте подписку в боте.\"": "\"Няма прыдатных аб'яў. Наладзьце падпіску ў боце.\"",
    "\"подходящих\"": "\"прыдатных\"",
    "\" новых за сутки\"": "\" новых за суткі\"",
    "\"обновлено \"": "\"абноўлена \"",
    "\"ошибка\"": "\"памылка\"",
  },
  pl: {
    "\"Токен виджета\"": "\"Token widżetu\"",
    "\"Вставьте токен, который прислал бот по команде /widget.\"": "\"Wklej token, który bot wysłał po komendzie /widget.\"",
    "\"Токен не подошёл. Вставьте новый из /widget в боте.\"": "\"Token nie pasuje. Wklej nowy z /widget w bocie.\"",
    "\"Сохранить\"": "\"Zapisz\"",
    "\"Отмена\"": "\"Anuluj\"",
    "\"Откройте скрипт в Scriptable и вставьте токен из /widget.\"": "\"Otwórz skrypt w Scriptable i wklej token z /widget.\"",
    "\"Токен устарел. Откройте скрипт и вставьте новый из /widget.\"": "\"Token wygasł. Otwórz skrypt i wklej nowy z /widget.\"",
    "\"Нет связи с сервером. Нажмите, чтобы открыть бота.\"": "\"Brak połączenia z serwerem. Dotknij, aby otworzyć bota.\"",
    "\"Нет подходящих объявлений. Настройте подписку в боте.\"": "\"Brak pasujących ogłoszeń. Ustaw subskrypcję w bocie.\"",
    "\"подходящих\"": "\"pasujących\"",
    "\" новых за сутки\"": "\" nowych dzisiaj\"",
    "\"обновлено \"": "\"zaktualizowano \"",
    "\"ошибка\"": "\"błąd\"",
  },
  en: {
    "\"Токен виджета\"": "\"Widget token\"",
    "\"Вставьте токен, который прислал бот по команде /widget.\"": "\"Paste the token the bot sent for the /widget command.\"",
    "\"Токен не подошёл. Вставьте новый из /widget в боте.\"": "\"The token did not work. Paste a new one from /widget in the bot.\"",
    "\"Сохранить\"": "\"Save\"",
    "\"Отмена\"": "\"Cancel\"",
    "\"Откройте скрипт в Scriptable и вставьте токен из /widget.\"": "\"Open the script in Scriptable and paste the token from /widget.\"",
    "\"Токен устарел. Откройте скрипт и вставьте новый из /widget.\"": "\"The token has expired. Open the script and paste a new one from /widget.\"",
    "\"Нет связи с сервером. Нажмите, чтобы открыть бота.\"": "\"No connection to the server. Tap to open the bot.\"",
    "\"Нет подходящих объявлений. Настройте подписку в боте.\"": "\"No matching listings. Set up a subscription in the bot.\"",
    "\"подходящих\"": "\"matching\"",
    "\" новых за сутки\"": "\" new today\"",
    "\"обновлено \"": "\"updated \"",
    "\"ошибка\"": "\"error\"",
  },
};
// «кто за этим стоит» — трест-строка в футере (E-E-A-T)
const PRIVACY_LABEL = KW.DICT.privacyLink; // { ru, pl, ua, by, en }

const FRAME = "// " + "=".repeat(75);
const WIDGET_COMMENT = {
  ru: null,
  ua: `${FRAME}
// Kwadrat PL — віджет для Scriptable (iOS). Справжній віджет на домашньому екрані
// без App Store та Apple Developer. Дані бере з нашого сервера за особистим
// віджет-токеном (команда /widget у @KwadratPLBot).
//
// Встановлення:
//   1. Поставте безкоштовний застосунок Scriptable з App Store.
//   2. Новий скрипт → вставте весь цей файл.
//   3. Натисніть ▶ — скрипт попросить токен (отримати: /widget у боті).
//      Токен зберігається у Зв'язці ключів iPhone, а не в тексті скрипта.
//   4. Домашній екран → віджет Scriptable (small або medium) → цей скрипт.
// Підтримує small, medium, large та екран блокування. Тап відкриває бота.
${FRAME}`,
  by: `${FRAME}
// Kwadrat PL — віджэт для Scriptable (iOS). Сапраўдны віджэт на хатнім экране
// без App Store і Apple Developer. Даныя бярэ з нашага сервера па асабістым
// віджэт-токене (каманда /widget у @KwadratPLBot).
//
// Усталяванне:
//   1. Пастаўце бясплатны дадатак Scriptable з App Store.
//   2. Новы скрыпт → устаўце ўвесь гэты файл.
//   3. Націсніце ▶ — скрыпт папросіць токен (атрымаць: /widget у боце).
//      Токен захоўваецца ў Звязцы ключоў iPhone, а не ў тэксце скрыпта.
//   4. Хатні экран → віджэт Scriptable (small альбо medium) → гэты скрыпт.
// Падтрымлівае small, medium, large і экран блакіроўкі. Тап адкрывае бота.
${FRAME}`,
  pl: `${FRAME}
// Kwadrat PL — widżet dla Scriptable (iOS). Prawdziwy widżet na ekranie głównym
// bez App Store i Apple Developer. Dane pobiera z naszego serwera przez osobisty
// token widżetu (komenda /widget w @KwadratPLBot).
//
// Instalacja:
//   1. Zainstaluj darmową aplikację Scriptable z App Store.
//   2. Nowy skrypt → wklej cały ten plik.
//   3. Naciśnij ▶ — skrypt poprosi o token (uzyskasz go komendą /widget w bocie).
//      Token jest w Pęku kluczy iPhone'a, nie w tekście skryptu.
//   4. Ekran główny → widżet Scriptable (small lub medium) → ten skrypt.
// Obsługuje small, medium, large i ekran blokady. Dotknięcie otwiera bota.
${FRAME}`,
  en: `${FRAME}
// Kwadrat PL — widget for Scriptable (iOS). A real home-screen widget without
// the App Store or an Apple Developer account. Fetches data from our server with
// your personal widget token (the /widget command in @KwadratPLBot).
//
// Install:
//   1. Get the free Scriptable app from the App Store.
//   2. New script → paste this whole file.
//   3. Tap ▶ — the script asks for the token (get it with /widget in the bot).
//      The token is kept in the iPhone Keychain, not in the script text.
//   4. Home screen → Scriptable widget (small or medium) → this script.
// Supports small, medium, large and the lock screen. Tap opens the bot.
${FRAME}`,
};

function widgetCodeFor(lang) {
  let code = WIDGET_CODE;
  const strs = WIDGET_STR[lang];
  if (strs) for (const [from, to] of Object.entries(strs)) code = code.split(from).join(to);
  const comment = WIDGET_COMMENT[lang];
  if (comment) {
    // заменяем шапку-комментарий (первые подряд идущие //-строки) на локализованную
    code = code.replace(/^(\/\/[^\n]*\n)+/, comment + "\n");
  }
  return code;
}

// ── конфиг ────────────────────────────────────────────────────────────────
const SITE = {
  domain: "https://kwadratpl.pl",
  bot: "https://t.me/KwadratPLBot",
  donate: "https://t.me/KwadratPLBot?start=donate", // звёзды Telegram через бота
  name: "Kwadrat PL",
  cities: ["warszawa", "krakow", "wroclaw", "gdansk", "poznan", "lodz", "zakopane", "bialystok"],
};


// порядок = порядок в sitemap; ru — корень и x-default
const LANGS = [
  { code: "ru", path: "", hreflang: "ru", locale: "ru_RU", htmlLang: "ru" },
  { code: "ua", path: "ua/", hreflang: "uk", locale: "uk_UA", htmlLang: "uk" },
  { code: "by", path: "by/", hreflang: "be", locale: "be_BY", htmlLang: "be" },
  { code: "pl", path: "pl/", hreflang: "pl", locale: "pl_PL", htmlLang: "pl" },
  { code: "en", path: "en/", hreflang: "en", locale: "en_US", htmlLang: "en" },
];

// узлы разметки, которые повторяем на каждой внутренней странице, чтобы ссылки
// author/publisher/isPartOf разрешались внутри самой страницы
const ORG_NODE = {
  "@type": "Organization",
  "@id": SITE.domain + "/#org",
  name: SITE.name,
  alternateName: "KwadratPL",
  url: SITE.domain + "/",
  logo: { "@type": "ImageObject", url: SITE.domain + "/icon-512.png", width: 512, height: 512 },
  sameAs: [SITE.bot],
};
const WEBSITE_NODE = {
  "@type": "WebSite",
  "@id": SITE.domain + "/#website",
  url: SITE.domain + "/",
  name: SITE.name,
  publisher: { "@id": SITE.domain + "/#org" },
};

const FEATURE_ICONS = ["search", "bell", "shield-check", "zap", "calculator", "book-open"];

// ── факты о данных: ЕДИНЫЙ источник для всех текстов сайта ─────────────────
// Откуда объявления, как часто обновляются, что именно ищет бот. Поменялись
// формулировки источников — правим только здесь и перегенерируем. Названия
// площадок в текстах сайта не упоминаем: только «публичные объявления с польских сайтов».
// Правило владельца: на сайте только то, что реально работает.
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const CLAIMS = {
  ru: { src: "польских сайтов недвижимости", nom: "объявления с разных сайтов", fresh: "несколько раз в день",
        owner: "Видно, кто сдаёт: собственник или агентство" },
  ua: { src: "польських сайтів нерухомості", nom: "оголошення з різних сайтів", fresh: "кілька разів на день",
        owner: "Видно, хто здає: власник чи агентство" },
  by: { src: "польскіх сайтаў нерухомасці", nom: "аб'явы з розных сайтаў", fresh: "некалькі разоў на дзень",
        owner: "Відаць, хто здае: уласнік ці агенцтва" },
  pl: { src: "polskich portali nieruchomości", nom: "ogłoszenia z różnych portali", fresh: "kilka razy dziennie",
        owner: "Widać, kto wynajmuje: właściciel czy biuro" },
  en: { src: "Polish property sites", nom: "listings from many sites", fresh: "several times a day",
        owner: "See who's renting: owner or agency" },
};

// ── контент по языкам ───────────────────────────────────────────────────────
const C = {
  ru: {
    title: "Аренда квартир и комнат в Польше в Telegram — Kwadrat PL",
    desc: `Аренда квартир и комнат в Польше: ${CLAIMS.ru.nom} в одном боте. Карта объявлений и оценка локации Варшавы, уведомления, AI-разбор. Бесплатно.`,
    eyebrow: "Telegram-бот для аренды в Польше",
    h1: "Аренда жилья в Польше: пусть дом найдётся сам",
    lead: `Kwadrat PL собирает свежие объявления с ${CLAIMS.ru.src} в один Telegram-бот. Подпишитесь на поиск — новые квартиры и комнаты придут прямо в чат.`,
    ctaPrimary: "Открыть бота в Telegram",
    ctaNote: "Без регистрации · 5 языков · внутри Telegram",
    donateText: "Kwadrat PL бесплатный и без рекламы. Донаты идут на оплату домена, сервера, AI-разбора и Google API.",
    donateCta: "Поддержать проект ⭐",
    trust: ["Бесплатно", CLAIMS.ru.owner, `Свежие объявления ${CLAIMS.ru.fresh}`, "AI-разбор + анти-скам"],
    featuresTitle: "Почему Kwadrat PL",
    features: [
      { t: "Несколько сайтов в одном поиске", d: `Квартиры на долгий срок и комнаты с ${CLAIMS.ru.src}. Одинаковые объявления с разных сайтов объединяются — без дублей в ленте.` },
      { t: "Уведомления о новом", d: `Подпишитесь на свой поиск — новое подходящее жильё придёт в чат, как только попадёт в базу (обновляем ${CLAIMS.ru.fresh}). Тихие часы ночью и пауза командой /off.` },
      { t: "Справедливая цена и анти-скам", d: "Бейдж «ниже/выше рынка района» по нашим данным и предупреждение о подозрительно дешёвых объявлениях — типичная приманка мошенников." },
      { t: "AI-разбор объявления", d: "Одна кнопка: перевод объявления на ваш язык, выжимка главного и оценка риска мошенничества по тексту." },
      { t: "Калькулятор заезда", d: "Сколько денег нужно на старте: аренда, czynsz, media, кауция и комиссия — считаем всё сразу, без сюрпризов." },
      { t: "Гайды для арендатора", d: "Как вернуть кауцию (с готовым шаблоном претензии), договор без ловушек, чек-лист осмотра и готовые фразы владельцу по-польски." },
    ],
    stepsTitle: "Как это работает",
    steps: [
      { t: "Откройте бота", d: "Нажмите кнопку и запустите Kwadrat PL в Telegram — приложение откроется прямо в чате." },
      { t: "Настройте поиск", d: "Выберите город, тип аренды, цену и фильтры. Результат обновляется мгновенно." },
      { t: "Получайте новое в чат", d: "Подпишитесь — и свежие объявления по вашему поиску будут приходить в чат сами." },
    ],
    shotsTitle: "Как это выглядит",
    shotsLead: "Поиск, справедливая цена и полная стоимость входа — всё внутри Telegram.",
    altHome: "Главный экран Kwadrat PL: поиск аренды жилья в 8 городах Польши",
    altCards: "Список квартир на аренду с фото, ценой и бейджем «ниже рынка»",
    altMap: "Карта объявлений Варшавы: цены и кластеры на векторной карте",
    altLoc: "Оценка локации в Варшаве: балл 0–100 и разбор по категориям",
    widgetTitle: "Виджет на домашний экран iPhone",
    widgetLead: "Сколько подходящих квартир и свежие цены — прямо на экране, не открывая Telegram. Через бесплатное приложение Scriptable, без App Store-платежей и аккаунта разработчика.",
    widgetImgAlt: "Виджет Kwadrat PL на домашнем экране iPhone: число подходящих квартир и цены аренды",
    widgetStepsTitle: "Как установить",
    widgetSteps: [
      "Установите бесплатное приложение Scriptable из App Store.",
      "Напишите нашему боту команду /widget — он пришлёт ваш личный токен.",
      "В Scriptable нажмите «+», удалите содержимое и вставьте код виджета (кнопка ниже).",
      "Нажмите ▶ внизу — скрипт попросит токен: вставьте его и нажмите «Сохранить». Токен хранится в Связке ключей iPhone, а не в тексте скрипта.",
      "Появится превью виджета.",
      "На домашнем экране: долгий тап → «+» → Scriptable → выберите размер → добавьте. Затем долгий тап по виджету → «Изменить виджет» → в поле Script выберите этот скрипт.",
    ],
    widgetCodeShow: "Показать код виджета",
    widgetCopy: "Скопировать код",
    widgetUseTitle: "Как пользоваться",
    widgetUse: [
      "Тап по виджету открывает приложение.",
      "Виджет обновляется по расписанию iOS (примерно раз в 15–30 минут) — это ограничение всех виджетов, не только нашего.",
      "Свежие квартиры всё равно приходят обычным уведомлением бота.",
    ],
    citiesTitle: "Города Польши",
    citiesLead: "Аренда квартир и комнат в 8 городах Польши:",
    faqTitle: "Частые вопросы",
    faq: [
      { q: "Это бесплатно?", a: "Да, полностью. Поиск, уведомления, гайды и калькулятор — без платы и без регистрации." },
      { q: "Откуда объявления?", a: `Мы собираем публичные объявления с ${CLAIMS.ru.src} и обновляем базу ${CLAIMS.ru.fresh}. Одинаковые лоты с разных сайтов объединяются.` },
      { q: "Что такое AI-разбор?", a: "Кнопка в карточке объявления: переводит текст на ваш язык, делает короткую выжимку и оценивает риск мошенничества по описанию." },
      { q: "На каких языках работает?", a: "Русский, украинский, белорусский, польский и английский. Язык переключается прямо в приложении." },
      { q: "Как понять, что цена справедливая?", a: "Бот считает медианную цену за м² по району и типу жилья из своих данных и показывает, насколько объявление дешевле или дороже рынка. Медиана берётся по выборке минимум из 6 объявлений; если по району данных мало, используется медиана по городу. Данные обновляются с каждым обновлением базы." },
      { q: "Нужно ли устанавливать приложение?", a: "Нет. Kwadrat PL работает внутри Telegram как Mini App — ничего ставить не нужно." },
      { q: "Есть ли виджет для iPhone?", a: "Да. Через бесплатное приложение Scriptable можно поставить на домашний экран виджет с числом подходящих квартир и свежими ценами — без App Store-платежей. Пошаговая инструкция — в разделе о виджете на этой странице." },
    ],
    finalTitle: "Пусть дом найдётся!",
    finalLead: "Откройте Kwadrat PL и подпишитесь на свой поиск — новое жильё придёт само.",
    finalCta: "Открыть бота в Telegram",
    footAbout: `Kwadrat PL — поиск аренды жилья в Польше на 5 языках: русский, украинский, белорусский, польский, английский. ${cap(CLAIMS.ru.nom)} в одном боте.`,
    footLang: "Язык",
    footRights: "Не является агентством недвижимости. Все объявления принадлежат их источникам.",
  },
  ua: {
    title: "Оренда квартир і кімнат у Польщі в Telegram — Kwadrat PL",
    desc: `Оренда квартир і кімнат у Польщі: ${CLAIMS.ua.nom} в одному боті. Мапа оголошень і оцінка локації Варшави, сповіщення, AI-розбір. Безкоштовно.`,
    eyebrow: "Telegram-бот для оренди в Польщі",
    h1: "Оренда житла в Польщі: хай дім знайдеться сам",
    lead: `Kwadrat PL збирає свіжі оголошення з ${CLAIMS.ua.src} в один Telegram-бот. Підпишіться на пошук — нові квартири й кімнати надійдуть просто в чат.`,
    ctaPrimary: "Відкрити бота в Telegram",
    ctaNote: "Без реєстрації · 5 мов · всередині Telegram",
    donateText: "Kwadrat PL безкоштовний і без реклами. Донати йдуть на оплату домену, сервера, AI-розбору та Google API.",
    donateCta: "Підтримати проєкт ⭐",
    trust: ["Безкоштовно", CLAIMS.ua.owner, `Свіжі оголошення ${CLAIMS.ua.fresh}`, "AI-розбір + анти-скам"],
    featuresTitle: "Чому Kwadrat PL",
    features: [
      { t: "Кілька сайтів в одному пошуку", d: `Квартири на тривалий строк і кімнати з ${CLAIMS.ua.src}. Однакові оголошення з різних сайтів об'єднуються — без дублів у стрічці.` },
      { t: "Сповіщення про нове", d: `Підпишіться на свій пошук — нове відповідне житло надійде в чат, щойно потрапить у базу (оновлюємо ${CLAIMS.ua.fresh}). Тихі години вночі та пауза командою /off.` },
      { t: "Справедлива ціна й анти-скам", d: "Бейдж «нижче/вище ринку району» за нашими даними та попередження про підозріло дешеві оголошення — типову приманку шахраїв." },
      { t: "AI-розбір оголошення", d: "Одна кнопка: переклад оголошення вашою мовою, вижимка головного й оцінка ризику шахрайства за текстом." },
      { t: "Калькулятор заїзду", d: "Скільки грошей потрібно на старті: оренда, czynsz, media, кауція та комісія — рахуємо все одразу, без сюрпризів." },
      { t: "Гайди для орендаря", d: "Як повернути кауцію (з готовим шаблоном претензії), договір без пасток, чек-лист огляду та готові фрази власнику польською." },
    ],
    stepsTitle: "Як це працює",
    steps: [
      { t: "Відкрийте бота", d: "Натисніть кнопку й запустіть Kwadrat PL у Telegram — застосунок відкриється просто в чаті." },
      { t: "Налаштуйте пошук", d: "Виберіть місто, тип оренди, ціну та фільтри. Результат оновлюється миттєво." },
      { t: "Отримуйте нове в чат", d: "Підпишіться — і свіжі оголошення за вашим пошуком надходитимуть у чат самі." },
    ],
    shotsTitle: "Як це виглядає",
    shotsLead: "Пошук, справедлива ціна й повна вартість входу — усе всередині Telegram.",
    altHome: "Головний екран Kwadrat PL: пошук оренди житла в 8 містах Польщі",
    altCards: "Список квартир на оренду з фото, ціною та бейджем «нижче ринку»",
    altMap: "Мапа оголошень Варшави: ціни й кластери на векторній мапі",
    altLoc: "Оцінка локації у Варшаві: бал 0–100 і розбір за категоріями",
    widgetTitle: "Віджет на домашній екран iPhone",
    widgetLead: "Скільки відповідних квартир і свіжі ціни — просто на екрані, не відкриваючи Telegram. Через безкоштовний застосунок Scriptable, без оплат App Store і акаунта розробника.",
    widgetImgAlt: "Віджет Kwadrat PL на домашньому екрані iPhone: число відповідних квартир і ціни оренди",
    widgetStepsTitle: "Як встановити",
    widgetSteps: [
      "Установіть безкоштовний застосунок Scriptable з App Store.",
      "Напишіть нашому боту команду /widget — він надішле ваш особистий токен.",
      "У Scriptable натисніть «+», видаліть вміст і вставте код віджета (кнопка нижче).",
      "Натисніть ▶ унизу — скрипт попросить токен: вставте його й натисніть «Зберегти». Токен зберігається у Зв'язці ключів iPhone, а не в тексті скрипта.",
      "З'явиться превʼю віджета.",
      "На домашньому екрані: довгий тап → «+» → Scriptable → виберіть розмір → додайте. Потім довгий тап по віджету → «Змінити віджет» → у полі Script виберіть цей скрипт.",
    ],
    widgetCodeShow: "Показати код віджета",
    widgetCopy: "Скопіювати код",
    widgetUseTitle: "Як користуватися",
    widgetUse: [
      "Тап по віджету відкриває застосунок.",
      "Віджет оновлюється за розкладом iOS (приблизно раз на 15–30 хвилин) — це обмеження всіх віджетів, не тільки нашого.",
      "Свіжі квартири все одно приходять звичайним сповіщенням бота.",
    ],
    citiesTitle: "Міста Польщі",
    citiesLead: "Оренда квартир і кімнат у 8 містах Польщі:",
    faqTitle: "Часті запитання",
    faq: [
      { q: "Це безкоштовно?", a: "Так, повністю. Пошук, сповіщення, гайди та калькулятор — без плати й без реєстрації." },
      { q: "Звідки оголошення?", a: `Ми збираємо публічні оголошення з ${CLAIMS.ua.src} і оновлюємо базу ${CLAIMS.ua.fresh}. Однакові лоти з різних сайтів об'єднуються.` },
      { q: "Що таке AI-розбір?", a: "Кнопка в картці оголошення: перекладає текст вашою мовою, робить коротку вижимку й оцінює ризик шахрайства за описом." },
      { q: "Якими мовами працює?", a: "Українська, російська, білоруська, польська та англійська. Мова перемикається просто в застосунку." },
      { q: "Як зрозуміти, що ціна справедлива?", a: "Бот рахує медіанну ціну за м² по району й типу житла зі своїх даних і показує, наскільки оголошення дешевше або дорожче за ринок. Медіана береться з вибірки щонайменше з 6 оголошень; якщо по району даних мало, використовується медіана по місту. Дані оновлюються з кожним оновленням бази." },
      { q: "Чи потрібно встановлювати застосунок?", a: "Ні. Kwadrat PL працює всередині Telegram як Mini App — нічого ставити не потрібно." },
      { q: "Чи є віджет для iPhone?", a: "Так. Через безкоштовний застосунок Scriptable можна поставити на домашній екран віджет із числом відповідних квартир і свіжими цінами — без оплат App Store. Покрокова інструкція вище." },
    ],
    finalTitle: "Хай дім знайдеться!",
    finalLead: "Відкрийте Kwadrat PL і підпишіться на свій пошук — нове житло надійде саме.",
    finalCta: "Відкрити бота в Telegram",
    footAbout: `Kwadrat PL — пошук оренди житла в Польщі 5 мовами: українська, російська, білоруська, польська, англійська. ${cap(CLAIMS.ua.nom)} в одному боті.`,
    footLang: "Мова",
    footRights: "Не є агентством нерухомості. Усі оголошення належать їхнім джерелам.",
  },
  pl: {
    title: "Wynajem mieszkań i pokoi w Polsce w Telegramie — Kwadrat PL",
    desc: `Mieszkania i pokoje na wynajem: ${CLAIMS.pl.nom} w jednym bocie. Mapa ogłoszeń i ocena lokalizacji w Warszawie, powiadomienia, analiza AI. Za darmo.`,
    eyebrow: "Bot Telegram do wynajmu w Polsce",
    h1: "Wynajem mieszkania w Polsce — niech dom znajdzie się sam",
    lead: `Kwadrat PL zbiera świeże ogłoszenia z ${CLAIMS.pl.src} w jednym bocie Telegram. Zasubskrybuj wyszukiwanie — nowe mieszkania i pokoje trafią prosto na czat.`,
    ctaPrimary: "Otwórz bota w Telegramie",
    ctaNote: "Bez rejestracji · 5 języków · w Telegramie",
    donateText: "Kwadrat PL jest darmowy i bez reklam. Wpłaty pokrywają koszty domeny, serwera, analizy AI i Google API.",
    donateCta: "Wesprzyj projekt ⭐",
    trust: ["Za darmo", CLAIMS.pl.owner, `Świeże ogłoszenia ${CLAIMS.pl.fresh}`, "Analiza AI + anti-scam"],
    featuresTitle: "Dlaczego Kwadrat PL",
    features: [
      { t: "Kilka portali w jednym wyszukiwaniu", d: `Mieszkania na dłużej i pokoje z ${CLAIMS.pl.src}. Te same ogłoszenia z różnych serwisów są łączone — bez duplikatów na liście.` },
      { t: "Powiadomienia o nowościach", d: `Zasubskrybuj swoje wyszukiwanie — nowe pasujące lokum trafi na czat, gdy tylko pojawi się w bazie (odświeżamy ${CLAIMS.pl.fresh}). Cisza nocna i pauza komendą /off.` },
      { t: "Uczciwa cena i anti-scam", d: "Znacznik „poniżej/powyżej rynku dzielnicy” z naszych danych i ostrzeżenie o podejrzanie tanich ogłoszeniach — typowej przynęcie oszustów." },
      { t: "Analiza AI ogłoszenia", d: "Jeden przycisk: tłumaczenie ogłoszenia na Twój język, streszczenie najważniejszego i ocena ryzyka oszustwa na podstawie treści." },
      { t: "Kalkulator wprowadzki", d: "Ile pieniędzy potrzeba na start: najem, czynsz, media, kaucja i prowizja — liczymy wszystko naraz, bez niespodzianek." },
      { t: "Poradniki dla najemcy", d: "Jak odzyskać kaucję (z gotowym wzorem wezwania), umowa bez pułapek, checklista oględzin i gotowe wiadomości do właściciela." },
    ],
    stepsTitle: "Jak to działa",
    steps: [
      { t: "Otwórz bota", d: "Kliknij przycisk i uruchom Kwadrat PL w Telegramie — aplikacja otworzy się prosto na czacie." },
      { t: "Ustaw wyszukiwanie", d: "Wybierz miasto, typ najmu, cenę i filtry. Wynik odświeża się natychmiast." },
      { t: "Dostawaj nowe na czat", d: "Zasubskrybuj — świeże ogłoszenia z Twojego wyszukiwania same będą trafiać na czat." },
    ],
    shotsTitle: "Jak to wygląda",
    shotsLead: "Wyszukiwanie, uczciwa cena i pełny koszt wejścia — wszystko w Telegramie.",
    altHome: "Ekran główny Kwadrat PL: wyszukiwanie wynajmu w 8 miastach w Polsce",
    altCards: "Lista mieszkań na wynajem ze zdjęciem, ceną i znacznikiem „poniżej rynku”",
    altMap: "Mapa ogłoszeń w Warszawie: ceny i klastry na mapie wektorowej",
    altLoc: "Ocena lokalizacji w Warszawie: wynik 0–100 i rozbicie na kategorie",
    widgetTitle: "Widżet na ekran główny iPhone'a",
    widgetLead: "Ile pasujących mieszkań i świeże ceny — prosto na ekranie, bez otwierania Telegrama. Przez darmową aplikację Scriptable, bez opłat App Store i konta developera.",
    widgetImgAlt: "Widżet Kwadrat PL na ekranie iPhone'a: liczba pasujących mieszkań i ceny najmu",
    widgetStepsTitle: "Jak zainstalować",
    widgetSteps: [
      "Zainstaluj darmową aplikację Scriptable z App Store.",
      "Napisz do naszego bota komendę /widget — odeśle Twój osobisty token.",
      "W Scriptable naciśnij „+”, usuń zawartość i wklej kod widżetu (przycisk poniżej).",
      "Naciśnij ▶ na dole — skrypt poprosi o token: wklej go i naciśnij „Zapisz”. Token jest w Pęku kluczy iPhone'a, nie w tekście skryptu.",
      "Pojawi się podgląd widżetu.",
      "Na ekranie głównym: przytrzymaj → „+” → Scriptable → wybierz rozmiar → dodaj. Potem przytrzymaj widżet → „Edytuj widżet” → w polu Script wybierz ten skrypt.",
    ],
    widgetCodeShow: "Pokaż kod widżetu",
    widgetCopy: "Skopiuj kod",
    widgetUseTitle: "Jak korzystać",
    widgetUse: [
      "Dotknięcie widżetu otwiera aplikację.",
      "Widżet odświeża się według harmonogramu iOS (mniej więcej co 15–30 minut) — to ograniczenie wszystkich widżetów, nie tylko naszego.",
      "Świeże mieszkania i tak przychodzą zwykłym powiadomieniem bota.",
    ],
    citiesTitle: "Miasta w Polsce",
    citiesLead: "Wynajem mieszkań i pokoi w 8 miastach w Polsce:",
    faqTitle: "Najczęstsze pytania",
    faq: [
      { q: "Czy to jest za darmo?", a: "Tak, w pełni. Wyszukiwanie, powiadomienia, poradniki i kalkulator — bez opłat i bez rejestracji." },
      { q: "Skąd pochodzą ogłoszenia?", a: `Zbieramy publiczne ogłoszenia z ${CLAIMS.pl.src} i odświeżamy bazę ${CLAIMS.pl.fresh}. Te same oferty z różnych serwisów są łączone.` },
      { q: "Czym jest analiza AI?", a: "Przycisk w ogłoszeniu: tłumaczy treść na Twój język, tworzy krótkie streszczenie i ocenia ryzyko oszustwa na podstawie opisu." },
      { q: "W jakich językach działa?", a: "Polski, ukraiński, rosyjski, białoruski i angielski. Język przełączysz bezpośrednio w aplikacji." },
      { q: "Jak poznać, że cena jest uczciwa?", a: "Bot liczy medianę ceny za m² według dzielnicy i typu lokum z własnych danych i pokazuje, o ile ogłoszenie jest tańsze lub droższe od rynku. Mediana liczona jest z próby co najmniej 6 ogłoszeń; gdy danych dla dzielnicy jest mało, używana jest mediana dla miasta. Dane odświeżają się z każdą aktualizacją bazy." },
      { q: "Czy trzeba instalować aplikację?", a: "Nie. Kwadrat PL działa wewnątrz Telegrama jako Mini App — niczego nie instalujesz." },
      { q: "Czy jest widżet na iPhone'a?", a: "Tak. Przez darmową aplikację Scriptable można dodać na ekran główny widżet z liczbą pasujących mieszkań i świeżymi cenami — bez opłat App Store. Instrukcja krok po kroku powyżej." },
    ],
    finalTitle: "Niech dom się znajdzie!",
    finalLead: "Otwórz Kwadrat PL i zasubskrybuj swoje wyszukiwanie — nowe lokum przyjdzie samo.",
    finalCta: "Otwórz bota w Telegramie",
    footAbout: `Kwadrat PL — wyszukiwanie mieszkań na wynajem w Polsce, 5 języków interfejsu. ${cap(CLAIMS.pl.nom)} w jednym bocie Telegram.`,
    footLang: "Język",
    footRights: "To nie jest agencja nieruchomości. Wszystkie ogłoszenia należą do ich źródeł.",
  },
  en: {
    title: "Flats and rooms for rent in Poland on Telegram — Kwadrat PL",
    desc: `Flats and rooms for rent in Poland: ${CLAIMS.en.nom} in one bot. Warsaw listings map and location score, alerts, AI breakdown. Free.`,
    eyebrow: "Telegram bot for renting in Poland",
    h1: "Rent an apartment in Poland — let your home find you",
    lead: `Kwadrat PL gathers fresh listings from ${CLAIMS.en.src} into one Telegram bot. Subscribe to a search and new flats and rooms land right in your chat.`,
    ctaPrimary: "Open the bot in Telegram",
    ctaNote: "No sign-up · 5 languages · inside Telegram",
    donateText: "Kwadrat PL is free and ad-free. Donations cover the domain, server, AI analysis and Google API costs.",
    donateCta: "Support the project ⭐",
    trust: ["Free", CLAIMS.en.owner, `Fresh listings ${CLAIMS.en.fresh}`, "AI breakdown + anti-scam"],
    featuresTitle: "Why Kwadrat PL",
    features: [
      { t: "Several sites in one search", d: `Long-term flats and rooms from ${CLAIMS.en.src}. The same listing across sites is merged — no duplicates in your feed.` },
      { t: "New-listing alerts", d: `Subscribe to your search and matching homes reach your chat as soon as they hit our database (refreshed ${CLAIMS.en.fresh}). Quiet hours at night and pause with /off.` },
      { t: "Fair price & anti-scam", d: "A below/above district-market badge from our own data, plus a warning on suspiciously cheap listings — a classic scam bait." },
      { t: "AI listing breakdown", d: "One button: translate the listing into your language, summarise the essentials and score the scam risk from the text." },
      { t: "Move-in calculator", d: "How much cash you need upfront: rent, czynsz, utilities, deposit and agent fee — all counted at once, no surprises." },
      { t: "Renter guides", d: "How to get your deposit back (with a ready demand letter), contract red flags, a viewing checklist and ready Polish messages to the owner." },
    ],
    stepsTitle: "How it works",
    steps: [
      { t: "Open the bot", d: "Tap the button and launch Kwadrat PL in Telegram — the app opens right inside your chat." },
      { t: "Set up a search", d: "Pick a city, rental type, price and filters. Results update instantly." },
      { t: "Get new ones in your chat", d: "Subscribe and fresh listings for your search arrive in your chat on their own." },
    ],
    shotsTitle: "How it looks",
    shotsLead: "Search, fair-price check and the full move-in cost — all inside Telegram.",
    altHome: "Kwadrat PL home screen: searching rentals across 8 cities in Poland",
    altCards: "List of flats for rent with photo, price and a below-market badge",
    altMap: "Warsaw listings map: prices and clusters on a vector map",
    altLoc: "Warsaw location score: 0–100 with a category breakdown",
    widgetTitle: "iPhone home-screen widget",
    widgetLead: "How many matching flats and the latest prices — right on your screen, without opening Telegram. Via the free Scriptable app, no App Store payments and no developer account.",
    widgetImgAlt: "Kwadrat PL widget on an iPhone home screen: number of matching flats and rental prices",
    widgetStepsTitle: "How to install",
    widgetSteps: [
      "Install the free Scriptable app from the App Store.",
      "Message our bot the /widget command — it sends your personal token.",
      "In Scriptable tap “+”, clear the contents and paste the widget code (button below).",
      "Tap ▶ at the bottom — the script asks for the token: paste it and tap “Save”. The token is kept in the iPhone Keychain, not in the script text.",
      "A widget preview appears.",
      "On the home screen: long-press → “+” → Scriptable → pick a size → add. Then long-press the widget → “Edit Widget” → in the Script field choose this script.",
    ],
    widgetCodeShow: "Show widget code",
    widgetCopy: "Copy code",
    widgetUseTitle: "How to use it",
    widgetUse: [
      "Tapping the widget opens the app.",
      "The widget refreshes on iOS's schedule (roughly every 15–30 minutes) — a limit of all widgets, not just ours.",
      "Fresh flats still arrive as a normal bot notification.",
    ],
    citiesTitle: "Cities in Poland",
    citiesLead: "Flats and rooms for rent in 8 cities across Poland:",
    faqTitle: "FAQ",
    faq: [
      { q: "Is it free?", a: "Yes, fully. Search, alerts, guides and the calculator — no fees and no sign-up." },
      { q: "Where do listings come from?", a: `We gather public listings from ${CLAIMS.en.src} and refresh the database ${CLAIMS.en.fresh}. The same offer across sites is merged.` },
      { q: "What is the AI breakdown?", a: "A button on each listing: it translates the text into your language, writes a short summary and scores the scam risk from the description." },
      { q: "Which languages are supported?", a: "English, Polish, Ukrainian, Belarusian and Russian. You switch the language right inside the app." },
      { q: "How do I know the price is fair?", a: "The bot computes the median price per m² by district and home type from its own data and shows how far a listing sits below or above the market. The median needs a sample of at least 6 listings; when a district has too little data, the city-wide median is used. Figures refresh with every database update." },
      { q: "Do I need to install an app?", a: "No. Kwadrat PL runs inside Telegram as a Mini App — nothing to install." },
      { q: "Is there an iPhone widget?", a: "Yes. Via the free Scriptable app you can add a home-screen widget showing the number of matching flats and the latest prices — no App Store payments. Step-by-step setup is in the widget section of this page." },
    ],
    finalTitle: "May your home find you!",
    finalLead: "Open Kwadrat PL and subscribe to your search — the right place will come to you.",
    finalCta: "Open the bot in Telegram",
    footAbout: `Kwadrat PL — finding rental homes in Poland, with a 5-language interface. ${cap(CLAIMS.en.nom)} in one Telegram bot.`,
    footLang: "Language",
    footRights: "Not a real-estate agency. All listings belong to their sources.",
  },
  by: {
    title: "Арэнда кватэр і пакояў у Польшчы ў Telegram — Kwadrat PL",
    desc: `Арэнда кватэр і пакояў у Польшчы: ${CLAIMS.by.nom} у адным боце. Мапа аб'яў і ацэнка лакацыі Варшавы, апавяшчэнні, AI-разбор. Бясплатна.`,
    eyebrow: "Telegram-бот для арэнды ў Польшчы",
    h1: "Арэнда жылля ў Польшчы: хай дом знойдзецца сам",
    lead: `Kwadrat PL збірае свежыя аб'явы з ${CLAIMS.by.src} у адзін Telegram-бот. Падпішыцеся на пошук — новыя кватэры і пакоі прыйдуць проста ў чат.`,
    ctaPrimary: "Адкрыць бота ў Telegram",
    ctaNote: "Без рэгістрацыі · 5 моў · унутры Telegram",
    donateText: "Kwadrat PL бясплатны і без рэкламы. Донаты ідуць на аплату дамена, сервера, AI-разбору і Google API.",
    donateCta: "Падтрымаць праект ⭐",
    trust: ["Бясплатна", CLAIMS.by.owner, `Свежыя аб'явы ${CLAIMS.by.fresh}`, "AI-разбор + анты-скам"],
    featuresTitle: "Чаму Kwadrat PL",
    features: [
      { t: "Некалькі сайтаў у адным пошуку", d: `Кватэры на доўгі тэрмін і пакоі з ${CLAIMS.by.src}. Аднолькавыя аб'явы з розных сайтаў аб'ядноўваюцца — без дублёў у стужцы.` },
      { t: "Апавяшчэнні пра новае", d: `Падпішыцеся на свой пошук — новае прыдатнае жыллё прыйдзе ў чат, як толькі трапіць у базу (абнаўляем ${CLAIMS.by.fresh}). Ціхія гадзіны ўначы і паўза камандай /off.` },
      { t: "Справядлівая цана і анты-скам", d: "Бэйдж «ніжэй/вышэй рынку раёна» па нашых даных і папярэджанне пра падазрона танныя аб'явы — тыповая прынада шахраяў." },
      { t: "AI-разбор аб'явы", d: "Адна кнопка: пераклад аб'явы на вашу мову, выжымка галоўнага і ацэнка рызыкі шахрайства па тэксце." },
      { t: "Калькулятар пераезду", d: "Колькі грошай трэба на старце: арэнда, czynsz, media, кауцыя і камісія — лічым усё адразу, без сюрпрызаў." },
      { t: "Гайды для арандатара", d: "Як вярнуць кауцыю (з гатовым шаблонам прэтэнзіі), дамова без пастак, чэк-ліст агляду і гатовыя фразы гаспадару па-польску." },
    ],
    stepsTitle: "Як гэта працуе",
    steps: [
      { t: "Адкрыйце бота", d: "Націсніце кнопку і запусціце Kwadrat PL у Telegram — праграма адкрыецца проста ў чаце." },
      { t: "Наладзьце пошук", d: "Абярыце горад, тып арэнды, цану і фільтры. Вынік абнаўляецца імгненна." },
      { t: "Атрымлівайце новае ў чат", d: "Падпішыцеся — і свежыя аб'явы па вашым пошуку будуць прыходзіць у чат самі." },
    ],
    shotsTitle: "Як гэта выглядае",
    shotsLead: "Пошук, справядлівая цана і поўны кошт уваходу — усё ўнутры Telegram.",
    altHome: "Галоўны экран Kwadrat PL: пошук арэнды жылля ў 8 гарадах Польшчы",
    altCards: "Спіс кватэр на арэнду з фота, цаной і бэйджам «ніжэй рынку»",
    altMap: "Мапа аб'яў Варшавы: цэны і кластары на вектарнай карце",
    altLoc: "Ацэнка лакацыі ў Варшаве: бал 0–100 і разбор па катэгорыях",
    widgetTitle: "Віджэт на хатні экран iPhone",
    widgetLead: "Колькі прыдатных кватэр і свежыя цэны — проста на экране, не адкрываючы Telegram. Праз бясплатны дадатак Scriptable, без плацяжоў App Store і акаунта распрацоўшчыка.",
    widgetImgAlt: "Віджэт Kwadrat PL на хатнім экране iPhone: колькасць прыдатных кватэр і цэны арэнды",
    widgetStepsTitle: "Як усталяваць",
    widgetSteps: [
      "Усталюйце бясплатны дадатак Scriptable з App Store.",
      "Напішыце нашаму боту каманду /widget — ён дашле ваш асабісты токен.",
      "У Scriptable націсніце «+», выдаліце змест і ўстаўце код віджэта (кнопка ніжэй).",
      "Націсніце ▶ унізе — скрыпт папросіць токен: устаўце яго і націсніце «Захаваць». Токен захоўваецца ў Звязцы ключоў iPhone, а не ў тэксце скрыпта.",
      "З'явіцца прэв'ю віджэта.",
      "На хатнім экране: доўгі тап → «+» → Scriptable → абярыце памер → дадайце. Потым доўгі тап па віджэце → «Змяніць віджэт» → у полі Script абярыце гэты скрыпт.",
    ],
    widgetCodeShow: "Паказаць код віджэта",
    widgetCopy: "Скапіраваць код",
    widgetUseTitle: "Як карыстацца",
    widgetUse: [
      "Тап па віджэце адкрывае дадатак.",
      "Віджэт абнаўляецца па раскладзе iOS (прыблізна раз у 15–30 хвілін) — гэта абмежаванне ўсіх віджэтаў, не толькі нашага.",
      "Свежыя кватэры ўсё роўна прыходзяць звычайным апавяшчэннем бота.",
    ],
    citiesTitle: "Гарады Польшчы",
    citiesLead: "Арэнда кватэр і пакояў у 8 гарадах Польшчы:",
    faqTitle: "Частыя пытанні",
    faq: [
      { q: "Гэта бясплатна?", a: "Так, цалкам. Пошук, апавяшчэнні, гайды і калькулятар — без платы і без рэгістрацыі." },
      { q: "Адкуль аб'явы?", a: `Мы збіраем публічныя аб'явы з ${CLAIMS.by.src} і абнаўляем базу ${CLAIMS.by.fresh}. Аднолькавыя лоты з розных сайтаў аб'ядноўваюцца.` },
      { q: "Што такое AI-разбор?", a: "Кнопка ў картцы аб'явы: перакладае тэкст на вашу мову, робіць кароткую выжымку і ацэньвае рызыку шахрайства па апісанні." },
      { q: "На якіх мовах працуе?", a: "Руская, украінская, беларуская, польская і англійская. Мова пераключаецца проста ў дадатку." },
      { q: "Як зразумець, што цана справядлівая?", a: "Бот лічыць медыянную цану за м² па раёне і тыпе жылля з уласных даных і паказвае, наколькі аб'ява танней ці даражэй за рынак. Медыяна бярэцца з выбаркі мінімум з 6 аб'яў; калі па раёне даных мала, выкарыстоўваецца медыяна па горадзе. Даныя абнаўляюцца з кожным абнаўленнем базы." },
      { q: "Ці трэба ўсталёўваць дадатак?", a: "Не. Kwadrat PL працуе ўнутры Telegram як Mini App — нічога ставіць не трэба." },
      { q: "Ці ёсць віджэт для iPhone?", a: "Так. Праз бясплатны дадатак Scriptable можна паставіць на хатні экран віджэт з колькасцю прыдатных кватэр і свежымі цэнамі — без плацяжоў App Store. Пакрокавая інструкцыя вышэй." },
    ],
    finalTitle: "Хай дом знойдзецца!",
    finalLead: "Адкрыйце Kwadrat PL і падпішыцеся на свой пошук — новае жыллё прыйдзе само.",
    finalCta: "Адкрыць бота ў Telegram",
    footAbout: `Kwadrat PL — пошук арэнды жылля ў Польшчы на 5 мовах: руская, украінская, беларуская, польская, англійская. ${cap(CLAIMS.by.nom)} у адным боце.`,
    footLang: "Мова",
    footRights: "Не з'яўляецца агенцтвам нерухомасці. Усе аб'явы належаць іх крыніцам.",
  },
};

// ── helpers ────────────────────────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const url = (path) => SITE.domain + "/" + path;

function altLinks(currentPath) {
  const links = LANGS.map(
    (l) => `<link rel="alternate" hreflang="${l.hreflang}" href="${url(l.path)}">`
  );
  links.push(`<link rel="alternate" hreflang="x-default" href="${url("")}">`);
  return links.join("\n");
}

function jsonLd(lang, meta) {
  const c = C[lang];
  const pageUrl = url(meta.path);
  const graph = [
    // общий @id на всех языках — без per-page свойств (язык живёт в WebPage)
    WEBSITE_NODE,
    ORG_NODE,
    {
      "@type": "WebPage",
      "@id": pageUrl + "#webpage",
      url: pageUrl,
      name: c.title,
      description: c.desc,
      inLanguage: meta.hreflang,
      dateModified: BUILD_DATE,
      isPartOf: { "@id": SITE.domain + "/#website" },
    },
    {
      // Mini App = веб-софт в WebView, не нативный бинарь → WebApplication
      "@type": "WebApplication",
      "@id": pageUrl + "#app",
      name: SITE.name,
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Any",
      browserRequirements: "Requires the Telegram app (iOS, Android, Desktop or Web)",
      url: pageUrl,
      installUrl: SITE.bot,
      inLanguage: LANGS.map((l) => l.hreflang),
      description: c.desc,
      screenshot: [url("shots/shot-home.webp"), url("shots/shot-cards.webp"),
                   url("shots/shot-map.webp"), url("shots/shot-loc.webp")],
      offers: { "@type": "Offer", price: "0", priceCurrency: "PLN" },
    },
    {
      "@type": "FAQPage",
      "@id": pageUrl + "#faq",
      inLanguage: meta.hreflang,
      mainEntity: c.faq.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
}

function langSwitcher(currentCode) {
  return LANGS.map((l) => {
    const on = l.code === currentCode;
    const label = l.code.toUpperCase();
    return on
      ? `<span class="lang on" aria-current="true">${label}</span>`
      : `<a class="lang" href="${url(l.path)}" hreflang="${l.hreflang}">${label}</a>`;
  }).join("");
}

function icon(name) {
  // svg из общего icons.js, с классом для размера
  return Icons.svg(name).replace("<svg ", '<svg class="ico" aria-hidden="true" ');
}

// ── шаблон страницы ─────────────────────────────────────────────────────────
function page(meta) {
  const lang = meta.code;
  const c = C[lang];
  const canonical = url(meta.path);
  const cities = SITE.cities.map((k) => CITY[k][lang]);

  const featureCards = c.features
    .map((f, i) => {
      // фича "Гайды для арендатора" (индекс 5) ведёт на хаб /guides/ — единственная кликабельная карточка
      const tag = i === 5 ? "a" : "article";
      const href = i === 5 ? ` href="${url(meta.path + "guides/")}"` : "";
      return `
      <${tag} class="card"${href}>
        <div class="ico-wrap">${icon(FEATURE_ICONS[i])}</div>
        <h3>${esc(f.t)}</h3>
        <p>${esc(f.d)}</p>
      </${tag}>`;
    })
    .join("");

  const stepItems = c.steps
    .map(
      (s, i) => `
      <li class="step">
        <div class="step-n">${i + 1}</div>
        <div><h3>${esc(s.t)}</h3><p>${esc(s.d)}</p></div>
      </li>`
    )
    .join("");

  const cityChips = SITE.cities
    .map((k) => `<a class="chip" href="${url(meta.path + "cities/" + k + "/")}">${esc(CITY[k][lang])}</a>`)
    .join("");

  const faqItems = c.faq
    .map(
      (f, i) => `
      <details class="faq" id="faq-${i + 1}">
        <summary><span role="heading" aria-level="3">${esc(f.q)}</span></summary>
        <div class="faq-a">${esc(f.a)}</div>
      </details>`
    )
    .join("");

  const trustItems = c.trust.map((tI) => `<span>${esc(tI)}</span>`).join("");

  const ogAlt = LANGS.filter((l) => l.code !== lang)
    .map((l) => `<meta property="og:locale:alternate" content="${l.locale}">`)
    .join("\n");

  return `<!DOCTYPE html>
<html lang="${meta.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.title)}</title>
<meta name="description" content="${esc(c.desc)}">
<link rel="canonical" href="${canonical}">
<link rel="preload" as="image" href="/logo.webp" fetchpriority="high">
${altLinks(meta.path)}
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#229ED9">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(c.title)}">
<meta property="og:description" content="${esc(c.desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${url("og.png")}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${meta.locale}">
${ogAlt}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(c.title)}">
<meta name="twitter:description" content="${esc(c.desc)}">
<meta name="twitter:image" content="${url("og.png")}">
<script type="application/ld+json">${jsonLd(lang, meta)}</script>
<style>
:root{
  color-scheme:light dark;
  --bg:#F2F2F7; --bg2:#ffffff; --card:#ffffff; --border:rgba(60,60,67,.29);
  --text:#000000; --muted:#6c6c70; --accent:#229ED9; --accent2:#1b8ec2;
  --link:#166a94; /* фирменный Telegram-синий #229ED9 на белом — только 3.0:1,
                      ниже WCAG AA (4.5:1) для мелкого текста; для ссылок/текста
                      берём затемнённый #166A94 (5.96:1), --accent для кнопок/иконок */
  --radius:20px; --radius-sm:14px; --maxw:1040px; --shadow:none;
  --nav-bg:rgba(242,242,247,.78);
}
@media (prefers-color-scheme:dark){
  :root{ --bg:#000000; --bg2:#1c1c1e; --card:#1c1c1e; --border:rgba(84,84,88,.65);
    --text:#ffffff; --muted:#8e8e93; --accent:#3aaee0; --accent2:#54baea; --link:#3aaee0;
    --nav-bg:rgba(0,0,0,.72); }
}
*,*::before,*::after{ box-sizing:border-box; -webkit-tap-highlight-color:transparent }
html{ scroll-behavior:smooth; -webkit-text-size-adjust:100% }
body{ margin:0; background:var(--bg); color:var(--text); line-height:1.5;
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji";
  -webkit-font-smoothing:antialiased; text-rendering:optimizeLegibility }
a{ color:inherit; text-decoration:none }
h1,h2,h3{ line-height:1.14; text-wrap:balance; margin:0; letter-spacing:-.022em }
p{ margin:0 }
.wrap{ max-width:var(--maxw); margin:0 auto; padding:0 20px }
.ico{ width:22px; height:22px; stroke-width:1.75 }

/* header — переведён под iOS nav bar: сильный blur + системная подложка */
.top{ position:sticky; top:0; z-index:10; background:var(--nav-bg);
  backdrop-filter:saturate(180%) blur(20px); -webkit-backdrop-filter:saturate(180%) blur(20px);
  border-bottom:.5px solid var(--border) }
.top .wrap{ display:flex; align-items:center; gap:16px; height:56px }
.brand{ display:flex; align-items:center; gap:9px; font-weight:700; font-size:17px; letter-spacing:-.01em }
.brand .mark{ width:32px; height:32px; border-radius:9px; display:inline-block; object-fit:contain }
.langs{ margin-left:auto; display:flex; gap:2px; background:var(--bg); padding:2px; border-radius:9px }
.lang{ font-size:13px; font-weight:600; color:var(--muted); padding:5px 9px; border-radius:7px;
  display:inline-flex; align-items:center; justify-content:center; min-height:30px; min-width:34px; transition:background .15s ease,color .15s ease }
.lang:hover{ color:var(--text) }
.lang.on{ color:var(--text); background:var(--card); box-shadow:0 1px 2.5px rgba(0,0,0,.13), 0 0 0 .5px rgba(0,0,0,.03) }
@media (prefers-color-scheme:dark){ .lang.on{ box-shadow:0 1px 2.5px rgba(0,0,0,.45) } }
.top .cta{ display:none }
@media(min-width:720px){ .top .cta{ display:inline-flex } }

/* buttons — капсулой, как в App Store/iOS-CTA; :active вместо hover-lift */
.btn{ display:inline-flex; align-items:center; gap:8px; font-weight:590; font-size:17px;
  padding:13px 24px; border-radius:999px; background:var(--accent); color:#fff;
  transition:transform .12s ease, opacity .12s ease; white-space:nowrap; -webkit-tap-highlight-color:transparent }
.btn:hover{ background:var(--accent2) }
.btn:active{ transform:scale(.96); opacity:.85 }
.btn svg{ width:19px; height:19px }
.btn.sm{ font-size:14px; padding:9px 16px }
.btn.ghost{ background:var(--bg2); color:var(--link); border:.5px solid var(--border) }
.btn.ghost:hover{ background:var(--card) }

/* hero */
.hero{ text-align:center; padding:56px 0 40px }
.hero-logo{ width:112px; height:112px; display:block; margin:0 auto 22px;
  filter:drop-shadow(0 10px 30px rgba(34,158,217,.25)) }
.eyebrow{ display:inline-block; font-size:13px; font-weight:600; letter-spacing:.02em;
  color:var(--accent); background:color-mix(in srgb,var(--accent) 12%,transparent);
  padding:6px 13px; border-radius:999px; margin-bottom:20px }
.hero h1{ font-size:clamp(30px,5.2vw,48px); font-weight:800; letter-spacing:-.025em }
.hero .lead{ max-width:620px; margin:20px auto 0; font-size:clamp(16px,2.2vw,19px); color:var(--muted) }
.hero .actions{ margin-top:30px; display:flex; flex-direction:column; align-items:center; gap:12px }
.hero .note{ font-size:13px; color:var(--muted) }
.trust{ display:flex; flex-wrap:wrap; justify-content:center; gap:8px 10px; margin-top:34px }
.trust span{ font-size:13px; font-weight:590; color:var(--muted); background:var(--bg2);
  border:.5px solid var(--border); padding:7px 13px; border-radius:999px }

/* sections */
section{ padding:52px 0 }
.sec-h{ text-align:center; font-size:clamp(22px,3.2vw,30px); font-weight:750; letter-spacing:-.018em; margin-bottom:8px }
.sec-lead{ text-align:center; color:var(--muted); max-width:560px; margin:0 auto 34px }
.alt{ background:var(--bg2) }

/* features — карточки в стиле iOS-виджета: плоские, radius-sm, hairline-бордер */
.grid{ display:grid; grid-template-columns:1fr; gap:12px }
@media(min-width:600px){ .grid{ grid-template-columns:1fr 1fr } }
@media(min-width:900px){ .grid{ grid-template-columns:1fr 1fr 1fr } }
.card{ display:block; background:var(--card); border:.5px solid var(--border); border-radius:var(--radius-sm);
  padding:20px; box-shadow:var(--shadow); transition:transform .12s ease, opacity .12s ease }
a.card:active{ transform:scale(.98); opacity:.8 }
.ico-wrap{ display:inline-flex; width:40px; height:40px; border-radius:10px; align-items:center; justify-content:center;
  color:var(--accent); background:color-mix(in srgb,var(--accent) 12%,transparent); margin-bottom:14px }
.card h3{ font-size:16px; font-weight:600; margin-bottom:5px; letter-spacing:-.012em }
.card p{ font-size:14px; color:var(--muted); line-height:1.45 }

/* steps */
.steps{ list-style:none; padding:0; margin:0; display:grid; gap:12px; max-width:720px; margin:0 auto }
/* десктоп: шаги на всю ширину контейнера, просторнее карточки */
@media(min-width:760px){
  .steps{ grid-template-columns:1fr 1fr 1fr; max-width:none; gap:18px }
  .step{ padding:26px 24px }
}
.step{ display:flex; gap:14px; align-items:flex-start; background:var(--card);
  border:.5px solid var(--border); border-radius:var(--radius-sm); padding:18px }
.step-n{ flex:none; width:30px; height:30px; border-radius:9px; font-weight:700; color:#fff;
  background:linear-gradient(135deg,var(--accent),var(--accent2)); display:flex; align-items:center; justify-content:center }
.step h3{ font-size:16px; font-weight:600; margin-bottom:4px }
.step p{ font-size:14px; color:var(--muted) }

/* cities — чипы-капсулы, как теги в iOS */
.chips{ display:flex; flex-wrap:wrap; justify-content:center; gap:9px }
.chip{ display:inline-flex; font-weight:590; font-size:15px; background:var(--card); border:.5px solid var(--border);
  padding:9px 17px; border-radius:999px; transition:transform .12s ease, opacity .12s ease }
a.chip:active{ transform:scale(.96); opacity:.75 }

/* screenshots — чистые скрины одного размера, скругление и тень рисует CSS */
.shots{ display:flex; gap:16px; justify-content:center; flex-wrap:wrap }
.shot{ margin:0; flex:0 1 220px; max-width:230px }
.shot img{ width:100%; height:auto; display:block; border-radius:20px;
  border:.5px solid var(--border); box-shadow:var(--shadow); background:var(--card) }

/* tool: оценка локации */
.tool-sec{ display:flex; gap:36px; align-items:center; flex-wrap:wrap; justify-content:center }
.tool-txt{ flex:1 1 340px; max-width:560px }
.tool-lead{ color:var(--muted); font-size:16.5px; line-height:1.65; margin:0 0 16px }
.tool-cats{ display:flex; flex-wrap:wrap; gap:8px; margin:0 0 20px }
.tool-img{ margin:0; flex:0 1 240px; max-width:250px }
.tool-img img{ width:100%; height:auto; display:block; border-radius:20px;
  border:.5px solid var(--border); box-shadow:var(--shadow); background:var(--card) }

/* widget */
.widget-sec{ display:flex; gap:32px; align-items:center; flex-wrap:wrap; justify-content:center }
.widget-txt{ flex:1 1 300px; max-width:460px }
.widget-txt .sec-h{ text-align:left }
.widget-lead{ color:var(--muted); margin:12px 0 18px }
.wsteps{ margin:0; padding-left:22px; display:grid; gap:9px; font-size:15px }
.wsteps li{ padding-left:3px }
.widget-img{ flex:0 1 440px; margin:0; max-width:100% }
.widget-img img{ width:100%; height:auto; display:block; border-radius:20px; box-shadow:var(--shadow) }
.widget-guide{ max-width:720px; margin:28px auto 0 }
.wg-h{ font-size:18px; font-weight:750; margin:22px 0 10px }
.wuse{ margin:0; padding-left:20px; display:grid; gap:8px; color:var(--muted); font-size:15px }
.wcode{ margin-top:6px; background:var(--card); border:.5px solid var(--border); border-radius:var(--radius-sm); overflow:hidden }
.wcode summary{ cursor:pointer; padding:14px 18px; font-weight:590; color:var(--link); list-style:none }
.wcode summary::-webkit-details-marker{ display:none }
.wcode-inner{ position:relative; border-top:.5px solid var(--border) }
.wcopy{ position:absolute; top:10px; right:10px; z-index:1; font-size:12px; font-weight:600;
  padding:6px 12px; border-radius:8px; border:.5px solid var(--border); background:var(--bg2);
  color:var(--text); cursor:pointer }
.wcode pre{ margin:0; padding:16px; overflow-x:auto; background:transparent }
.wcode code{ font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:12.5px;
  line-height:1.5; color:var(--text); white-space:pre }

/* faq — грид-список Settings-стиля: единый контейнер, разделители, шеврон вместо +/– */
.faq-list{ max-width:720px; margin:0 auto; background:var(--card); border:.5px solid var(--border);
  border-radius:var(--radius-sm); overflow:hidden }
.faq{ border-bottom:.5px solid var(--border) }
.faq:last-child{ border-bottom:0 }
.faq summary{ cursor:pointer; padding:15px 18px; font-weight:590; font-size:15.5px; list-style:none;
  display:flex; justify-content:space-between; align-items:center; gap:12px }
.faq summary::-webkit-details-marker{ display:none }
.faq summary::after{ content:""; flex:none; width:9px; height:9px; margin-right:2px;
  border-right:1.6px solid var(--muted); border-bottom:1.6px solid var(--muted);
  transform:rotate(-45deg); transition:transform .18s ease }
.faq[open] summary::after{ transform:rotate(45deg) }
.faq-a{ padding:0 18px 16px; color:var(--muted); font-size:14.5px }

/* final cta */
.final{ text-align:center }
.final .box{ background:linear-gradient(135deg,var(--accent),var(--accent2)); color:#fff;
  border-radius:var(--radius); padding:32px 28px }
.final h2{ font-size:clamp(22px,3.6vw,30px); font-weight:750; color:#fff }
.final p{ max-width:520px; margin:10px auto 22px; color:rgba(255,255,255,.92) }
.final .btn{ background:#fff; color:var(--accent2); box-shadow:0 4px 14px rgba(0,0,0,.18) }
.final .btn:hover{ background:#f0f6fa }
.final .btn:active{ box-shadow:0 2px 8px rgba(0,0,0,.18) }

/* donate */
.donate .d-box{ max-width:720px; margin:0 auto; background:var(--card); border:.5px solid var(--border);
  border-radius:var(--radius-sm); padding:20px 24px; display:flex; flex-wrap:wrap; align-items:center;
  justify-content:center; text-align:center; gap:10px 18px }
.donate p{ color:var(--muted); font-size:14.5px; margin:0 }
.donate .d-h{ flex-basis:100%; font-size:16px; font-weight:600 }

/* footer */
footer{ border-top:.5px solid var(--border); padding:40px 0; margin-top:20px }
.foot-grid{ display:flex; flex-wrap:wrap; gap:24px; justify-content:space-between; align-items:flex-start }
.foot-about{ max-width:420px; color:var(--muted); font-size:13.5px }
.foot-about .brand{ margin-bottom:10px; color:var(--text) }
.foot-langs{ display:flex; gap:2px; flex-wrap:wrap; background:var(--bg); padding:2px; border-radius:9px; width:fit-content }
.foot-langs .lang{ border:0 }
.foot-legal{ margin-top:26px; color:var(--muted); font-size:12.5px; border-top:.5px solid var(--border); padding-top:18px }
</style>
</head>
<body>

<header class="top">
  <div class="wrap">
    <a class="brand" href="${url(meta.path)}" aria-label="${esc(SITE.name)}">
      <img class="mark" src="/logo.webp" alt="" width="34" height="34"> ${esc(SITE.name)}
    </a>
    <nav class="langs" aria-label="${esc(c.footLang)}">${langSwitcher(lang)}</nav>
    <a class="btn sm cta" href="${SITE.bot}" rel="noopener">${Icons.svg("send")} Telegram</a>
  </div>
</header>

<main>
  <section class="hero">
    <div class="wrap">
      <img class="hero-logo" src="/logo.webp" alt="${esc(SITE.name)}" width="112" height="112" fetchpriority="high">
      <span class="eyebrow">${esc(c.eyebrow)}</span>
      <h1>${esc(c.h1)}</h1>
      <p class="lead">${esc(c.lead)}</p>
      <div class="actions">
        <a class="btn" href="${SITE.bot}" rel="noopener">${Icons.svg("send")} ${esc(c.ctaPrimary)}</a>
        <span class="note">${esc(c.ctaNote)}</span>
      </div>
      <div class="trust">${trustItems}</div>
    </div>
  </section>

  <section class="alt">
    <div class="wrap">
      <h2 class="sec-h">${esc(c.featuresTitle)}</h2>
      <div class="grid">${featureCards}</div>
    </div>
  </section>

  <section>
    <div class="wrap">
      <div class="tool-sec">
        <div class="tool-txt">
          <h2 class="sec-h" style="text-align:left">📍 ${esc(TOOL[lang].h1)}</h2>
          <p class="tool-lead">${esc(TOOL[lang].lead)}</p>
          <div class="tool-cats">${["catTransport", "catInfra", "catSchools", "catGreen"]
            .map((k, i) => `<span class="chip">${["🚇", "🛒", "🏫", "🌳"][i]} ${esc(KW.DICT[k][lang])}</span>`).join("")}</div>
          <a class="btn" href="${url(meta.path + TOOL_SLUG)}">📍 ${esc(TOOL[lang].btn)}</a>
        </div>
        <figure class="tool-img"><a href="${url(meta.path + TOOL_SLUG)}"><picture>
          <source srcset="/shots/shot-loc-dark.webp?v=${SHOTS_VER}" media="(prefers-color-scheme: dark)">
          <img src="/shots/shot-loc.webp?v=${SHOTS_VER}" width="760" height="1645" loading="lazy" alt="${esc(c.altLoc)}">
        </picture></a></figure>
      </div>
    </div>
  </section>

  <section class="alt">
    <div class="wrap">
      <h2 class="sec-h">${esc(c.stepsTitle)}</h2>
      <ol class="steps">${stepItems}</ol>
    </div>
  </section>

  <section>
    <div class="wrap">
      <h2 class="sec-h">${esc(c.shotsTitle)}</h2>
      <p class="sec-lead">${esc(c.shotsLead)}</p>
      <div class="shots">${["home", "cards", "map", "loc"].map((s) => `
        <figure class="shot"><picture>
          <source srcset="/shots/shot-${s}-dark.webp?v=${SHOTS_VER}" media="(prefers-color-scheme: dark)">
          <img src="/shots/shot-${s}.webp?v=${SHOTS_VER}" width="760" height="1645" loading="lazy" alt="${esc(c["alt" + s[0].toUpperCase() + s.slice(1)])}">
        </picture></figure>`).join("")}
      </div>
    </div>
  </section>

  <section>
    <div class="wrap">
      <div class="widget-sec">
        <div class="widget-txt">
          <h2 class="sec-h">${esc(c.widgetTitle)}</h2>
          <p class="widget-lead">${esc(c.widgetLead)}</p>
        </div>
        <figure class="widget-img"><img src="/shots/shot-widget.webp" width="520" height="420" loading="lazy" alt="${esc(c.widgetImgAlt)}"></figure>
      </div>
      <div class="widget-guide">
        <h3 class="wg-h">${esc(c.widgetStepsTitle)}</h3>
        <ol class="wsteps">${c.widgetSteps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        <details class="wcode" data-src="/widget-code/kwadrat-widget-${lang}.js">
          <summary>${esc(c.widgetCodeShow)}</summary>
          <div class="wcode-inner">
            <button type="button" class="wcopy" onclick="navigator.clipboard.writeText(this.nextElementSibling.innerText); this.textContent='✓'">${esc(c.widgetCopy)}</button>
            <pre><code><a href="/widget-code/kwadrat-widget-${lang}.js">kwadrat-widget-${lang}.js</a></code></pre>
          </div>
        </details>
        <script>
        document.querySelectorAll("details.wcode[data-src]").forEach(function (d) {
          d.addEventListener("toggle", function () {
            if (!d.open || d.dataset.loaded) return;
            fetch(d.dataset.src).then(function (r) { return r.text(); }).then(function (t) {
              d.querySelector("code").textContent = t; d.dataset.loaded = "1";
            });
          });
        });
        </script>
        <h3 class="wg-h">${esc(c.widgetUseTitle)}</h3>
        <ul class="wuse">${c.widgetUse.map((u) => `<li>${esc(u)}</li>`).join("")}</ul>
      </div>
    </div>
  </section>

  <section class="alt">
    <div class="wrap">
      <h2 class="sec-h">${esc(c.citiesTitle)}</h2>
      <p class="sec-lead">${esc(c.citiesLead)}</p>
      <div class="chips">${cityChips}</div>
      <p><a href="${url(meta.path + "cities/")}" style="color:var(--link);font-weight:590">${esc(SEE_ALSO[lang].allCities)} →</a></p>
    </div>
  </section>

  <section>
    <div class="wrap">
      <h2 class="sec-h">${esc(c.faqTitle)}</h2>
      <div class="faq-list">${faqItems}</div>
    </div>
  </section>

  <section class="final">
    <div class="wrap">
      <div class="box">
        <h2>${esc(c.finalTitle)}</h2>
        <p>${esc(c.finalLead)}</p>
        <a class="btn" href="${SITE.bot}" rel="noopener">${Icons.svg("send")} ${esc(c.finalCta)}</a>
      </div>
    </div>
  </section>
${SITE.donate ? `
  <section class="donate">
    <div class="wrap">
      <div class="d-box">
        <h2 class="d-h">${esc(c.donateCta.replace("⭐", "").trim())}</h2>
        <p>${esc(c.donateText)}</p>
        <a class="btn sm" href="${SITE.donate}" target="_blank" rel="noopener">${Icons.svg("star")} ${esc(c.donateCta.replace("⭐", "").trim())}</a>
      </div>
    </div>
  </section>` : ""}
</main>

<footer>
  <div class="wrap">
    <div class="foot-grid">
      <div class="foot-about">
        <div class="brand"><img class="mark" src="/logo.webp" alt="" width="34" height="34"> ${esc(SITE.name)}</div>
        <p>${esc(c.footAbout)}</p>
      </div>
      <div>
        <div style="font-weight:700;margin-bottom:10px">${esc(c.footLang)}</div>
        <div class="foot-langs">${langSwitcher(lang)}</div>
      </div>
    </div>
    <div class="foot-legal">© ${esc(SITE.name)} · ${esc(c.footRights)} · <a href="${url(meta.path + "privacy/")}" style="color:var(--link)">${esc(PRIVACY_LABEL[lang])}</a>${SITE.donate ? ` · <a href="${SITE.donate}" target="_blank" rel="noopener" style="color:var(--link)">${esc(c.donateCta)}</a>` : ""}</div>
  </div>
</footer>

</body>
</html>
`;
}

// ── sitemap + robots ─────────────────────────────────────────────────────────
function sitemap() {
  // (suffix, priority, changefreq) — главная и privacy, каждая своей hreflang-группой
  const groups = [
    { suffix: "", priority: (m) => (m.code === "ru" ? "1.0" : "0.9"), changefreq: "daily" },
    { suffix: "privacy/", priority: () => "0.3", changefreq: "monthly" },
    { suffix: "guides/", priority: () => "0.6", changefreq: "monthly" },
    { suffix: "cities/", priority: () => "0.7", changefreq: "weekly" },
    { suffix: TOOL_SLUG, priority: () => "0.8", changefreq: "weekly" },
    { suffix: TOOL_KRK_SLUG, priority: () => "0.8", changefreq: "weekly" },
    ...GUIDES.map((g) => ({ suffix: `guides/${g.slug}/`, priority: () => "0.7", changefreq: "monthly" })),
    ...SITE.cities.map((c) => ({ suffix: `cities/${c}/`, priority: () => "0.7", changefreq: "weekly" })),
  ];
  const items = groups.flatMap((g) =>
    LANGS.map((meta) => {
      const alts = LANGS.map(
        (l) => `    <xhtml:link rel="alternate" hreflang="${l.hreflang}" href="${url(l.path + g.suffix)}"/>`
      ).join("\n");
      const xdef = `    <xhtml:link rel="alternate" hreflang="x-default" href="${url(g.suffix)}"/>`;
      return `  <url>
    <loc>${url(meta.path + g.suffix)}</loc>
    <lastmod>${BUILD_DATE}</lastmod>
${alts}
${xdef}
    <changefreq>${g.changefreq}</changefreq>
    <priority>${g.priority(meta)}</priority>
  </url>`;
    })
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${items}
</urlset>
`;
}

// ── privacy-страница (тексты — single source из webapp/privacy.html) ─────────
const PRIV = (() => {
  const html = readFileSync(join(__dirname, "..", "..", "webapp", "privacy.html"), "utf8");
  const m = html.match(/var P = (\{[\s\S]*?\n\});/);
  if (!m) throw new Error("PRIV: не нашёл объект P в webapp/privacy.html");
  return new Function("return " + m[1])();
})();

function privacyPage(meta) {
  const lang = meta.code;
  const p = PRIV[lang];
  const c = C[lang];
  const title = `${PRIVACY_LABEL[lang]} — ${SITE.name}`;
  const canonical = url(meta.path + "privacy/");
  const alts = LANGS.map(
    (l) => `<link rel="alternate" hreflang="${l.hreflang}" href="${url(l.path + "privacy/")}">`
  ).join("\n") + `\n<link rel="alternate" hreflang="x-default" href="${url("privacy/")}">`;
  const sections = p.sections.map((s) => `
    <h2>${esc(s.h)}</h2>
    ${s.p ? s.p.map((t) => `<p>${t}</p>`).join("\n    ") : ""}
    ${s.list ? `<ul>${s.list.map((t) => `<li>${t}</li>`).join("")}</ul>` : ""}`).join("\n");
  const ld = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [ORG_NODE, WEBSITE_NODE, {
      "@type": "WebPage",
      "@id": canonical + "#webpage",
      url: canonical,
      name: title,
      description: p.sub,
      inLanguage: meta.hreflang,
      dateModified: BUILD_DATE,
      isPartOf: { "@id": SITE.domain + "/#website" },
    }],
  });
  return `<!DOCTYPE html>
<html lang="${meta.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(p.sub)}">
<link rel="canonical" href="${canonical}">
${alts}
<meta name="robots" content="index, follow">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(p.sub)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${url("og.png")}">
<meta property="og:locale" content="${meta.locale}">
<script type="application/ld+json">${ld}</script>
<style>
:root{ color-scheme:light dark; --bg:#F2F2F7; --card:#ffffff; --text:#000000; --muted:#6c6c70; --accent:#229ED9; --link:#166a94; --border:rgba(60,60,67,.29) }
@media (prefers-color-scheme:dark){ :root{ --bg:#000000; --card:#1c1c1e; --text:#ffffff; --muted:#8e8e93; --accent:#3aaee0; --link:#3aaee0; --border:rgba(84,84,88,.65) } }
*{ box-sizing:border-box; -webkit-tap-highlight-color:transparent }
body{ margin:0; background:var(--bg); color:var(--text); line-height:1.55;
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,Helvetica,Arial,sans-serif }
main{ max-width:720px; margin:0 auto; padding:40px 20px 60px }
h1{ font-size:clamp(26px,4.5vw,34px); line-height:1.14; letter-spacing:-.022em; margin:0 0 10px; font-weight:750 }
.sub{ color:var(--muted); margin:0 0 28px }
h2{ font-size:19px; font-weight:600; letter-spacing:-.015em; margin:28px 0 8px }
ul{ margin:0; padding-left:22px }
li{ margin:6px 0 }
p{ margin:8px 0 }
a{ color:var(--link); text-decoration:none }
.back{ display:inline-block; margin-top:32px; font-weight:590 }
.upd{ color:var(--muted); font-size:13px; margin-top:24px }
</style>
</head>
<body>
<main>
  <h1>${esc(PRIVACY_LABEL[lang])}</h1>
  <p class="sub">${esc(p.sub)}</p>
${sections}
  <p>${esc(p.contact)}<a href="${SITE.bot}" rel="noopener">@KwadratPLBot</a></p>
  <p class="upd">${esc(p.updated)}</p>
  <a class="back" href="${url(meta.path)}">← ${esc(SITE.name)}</a>
</main>
</body>
</html>
`;
}

// ── гайды (single source: webapp/*.html, var GUIDE / GROUPS / PHRASES / L10N) ──
// Извлекаем инлайн-<script> каждой страницы «Полезное» и выполняем в песочнице
// vm — так тексты живут только в webapp/, а сайт их просто зеркалит (как P выше).
function runPageScript(file) {
  // CRLF → LF: на Windows-чекауте (core.autocrlf) регекс иначе не находил скрипт
  const html = readFileSync(join(__dirname, "..", "..", "webapp", file), "utf8").replace(/\r\n/g, "\n");
  const m = html.match(/<script>\n"use strict";\n([\s\S]*?)\n<\/script>/);
  if (!m) throw new Error(`guide: не нашёл инлайн <script> в webapp/${file}`);
  const sandbox = {
    console,
    URLSearchParams,
    location: { search: "" },
    navigator: {},
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    document: {
      title: "",
      getElementById() { return { style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {} } }; },
      querySelectorAll() { return []; },
      querySelector() { return { classList: { add() {}, toggle() {}, remove() {} } }; },
    },
    I18N: { lang: "ru", t: () => "", hydrate() {} },
    Icons: { svg: () => "", hydrate() {} },
    Guide: { renderArticle() {}, copyText() {}, esc: (s) => String(s), pick: (d) => d.ru },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(m[1], sandbox);
  return sandbox;
}

const GSRC = {
  scam: runPageScript("scam.html"),
  kaucja: runPageScript("kaucja.html"),
  umowa: runPageScript("umowa.html"),
  najem: runPageScript("najem.html"),
  checklist: runPageScript("checklist.html"),
  phrases: runPageScript("phrases.html"),
  koszty: runPageScript("koszty.html"),
};

// сайт поддерживает 4 языка (без 'by' — см. LANGS); pick() берёт то, что есть
function pickLang(data, lang) { return (data && (data[lang] || data.ru)) || {}; }

const GUIDES = [
  { slug: "scam", icon: "shield-check", type: "article", dictKey: "cellScamT",
    seo: {
      ru: { title: "Мошенники при аренде квартиры: как проверить объявление",
        desc: "Поиск по фотографиям через Google Lens, Яндекс и TinEye, красные флаги в объявлении и переписке, безопасная оплата и что делать, если деньги уже переведены." },
      pl: { title: "Oszustwo przy wynajmie mieszkania: jak sprawdzić ogłoszenie",
        desc: "Wyszukiwanie po zdjęciach przez Google Lens, Yandex i TinEye, czerwone flagi w ogłoszeniu i rozmowie, bezpieczna płatność i co robić, gdy pieniądze już przelane." },
      ua: { title: "Шахраї при оренді квартири: як перевірити оголошення",
        desc: "Пошук за фотографіями через Google Lens, Яндекс і TinEye, червоні прапорці в оголошенні й листуванні, безпечна оплата і що робити, якщо гроші вже переказані." },
      en: { title: "How to spot a rental scam in Poland: red flags and checks",
        desc: "Reverse image search with Google Lens, Yandex and TinEye, red flags in the listing and the chat, safe payment rules and what to do if you already sent money." },
      by: { title: "Ашуканцы пры арэндзе кватэры: як праверыць аб'яву",
        desc: "Пошук па фатаграфіях праз Google Lens, Яндэкс і TinEye, чырвоныя сцягі ў аб'яве і перапісцы, бяспечная аплата і што рабіць, калі грошы ўжо пераведзены." },
    } },
  { slug: "kaucja", icon: "wallet", type: "article", dictKey: "cellKaucjaT",
    seo: {
      ru: { title: "Как вернуть кауцию за квартиру в Польше + шаблон претензии",
        desc: "Что говорит закон о kaucja, как задокументировать состояние квартиры, что считается нормальным износом и как составить wezwanie do zapłaty, если депозит не возвращают." },
      pl: { title: "Jak odzyskać kaucję za mieszkanie — poradnik i wzór wezwania",
        desc: "Co mówi ustawa o kaucji, jak udokumentować stan mieszkania, co to normalne zużycie i jak napisać wezwanie do zapłaty, gdy właściciel nie oddaje kaucji." },
      ua: { title: "Як повернути кауцію за квартиру в Польщі + шаблон претензії",
        desc: "Що каже закон про kaucja, як задокументувати стан квартири, що вважається нормальним зносом і як скласти wezwanie do zapłaty, якщо депозит не повертають." },
      en: { title: "Get your rental deposit back in Poland + letter template",
        desc: "Poland's kaucja law: documenting the flat's condition, what counts as normal wear, and how to write a wezwanie do zapłaty if the deposit isn't returned." },
      by: { title: "Як вярнуць кауцыю за кватэру ў Польшчы + шаблон прэтэнзіі",
        desc: "Што кажа закон пра kaucja, як задакументаваць стан кватэры, што лічыцца нармальным зносам і як скласці wezwanie do zapłaty, калі дэпазіт не вяртаюць." },
    } },
  { slug: "umowa", icon: "file-text", type: "article", dictKey: "cellUmowaT",
    seo: {
      ru: { title: "Договор аренды в Польше: на что смотреть, red flags",
        desc: "Разбор договора найма: обязательные пункты, за что реально отвечает арендатор, типичные ловушки владельцев и что проверить перед подписью." },
      pl: { title: "Umowa najmu mieszkania — na co zwrócić uwagę, czerwone flagi",
        desc: "Przewodnik po umowie najmu: obowiązkowe zapisy, za co faktycznie odpowiada najemca, typowe pułapki wynajmujących i co sprawdzić przed podpisem." },
      ua: { title: "Договір оренди квартири в Польщі: на що дивитися, red flags",
        desc: "Розбір договору найму: обов'язкові пункти, за що реально відповідає орендар, типові пастки власників і що перевірити перед підписом." },
      en: { title: "Poland rental contract guide: what to check, red flags",
        desc: "A walkthrough of a Polish lease: mandatory clauses, what tenants are actually liable for, common landlord traps, and what to check before signing." },
      by: { title: "Дамова арэнды ў Польшчы: на што глядзець, red flags",
        desc: "Разбор дамовы найму: абавязковыя пункты, за што рэальна адказвае арандатар, тыповыя пасткі гаспадароў і што праверыць перад подпісам." },
    } },
  { slug: "najem", icon: "shield-check", type: "article", dictKey: "cellNajemT",
    seo: {
      ru: { title: "Najem okazjonalny и meldunek: что знать арендатору", h1: "Najem okazjonalny и meldunek: что знать арендатору",
        desc: "Чем najem okazjonalny отличается от обычного договора, зачем нужен meldunek и karta pobytu, какие вопросы задать владельцу перед арендой." },
      pl: { title: "Najem okazjonalny i meldunek — co musi wiedzieć najemca", h1: "Najem okazjonalny i meldunek — co musi wiedzieć najemca",
        desc: "Czym różni się najem okazjonalny od zwykłego, po co jest zameldowanie i karta pobytu, jakie pytania zadać wynajmującemu przed najmem." },
      ua: { title: "Najem okazjonalny і meldunek: що знати орендарю", h1: "Najem okazjonalny і meldunek: що знати орендарю",
        desc: "Чим najem okazjonalny відрізняється від звичайного договору, навіщо потрібен meldunek і karta pobytu, які питання поставити власнику." },
      en: { title: "Najem okazjonalny & meldunek in Poland: a tenant's guide", h1: "Najem okazjonalny & meldunek: a tenant's guide",
        desc: "How najem okazjonalny differs from a standard lease, why meldunek and karta pobytu matter, and what to ask the landlord before renting." },
      by: { title: "Najem okazjonalny і meldunek: што ведаць арандатару", h1: "Najem okazjonalny і meldunek: што ведаць арандатару",
        desc: "Чым najem okazjonalny адрозніваецца ад звычайнай дамовы, навошта патрэбны meldunek і karta pobytu, якія пытанні задаць гаспадару перад арэндай." },
    } },
  { slug: "checklist", icon: "check-square", type: "checklist", dictKey: "cellCheckT",
    seo: {
      ru: { title: "Чек-лист осмотра квартиры перед арендой: 29 пунктов",
        desc: "Интерактивный чек-лист: что проверить на просмотре — документы, стены и сантехника, электрика, отопление, район. Прогресс сохраняется в браузере." },
      pl: { title: "Checklista oględzin mieszkania przed najmem (29 punktów)",
        desc: "Interaktywna checklista: co sprawdzić podczas oglądania — dokumenty, ściany i hydraulika, elektryka, ogrzewanie, okolica. Postęp zapisuje się w przeglądarce." },
      ua: { title: "Чек-лист огляду квартири перед орендою: 29 пунктів",
        desc: "Інтерактивний чек-лист: що перевірити на огляді — документи, стіни й сантехніка, електрика, опалення, район. Прогрес зберігається в браузері." },
      en: { title: "Poland flat-viewing checklist (29 points)",
        desc: "An interactive checklist for viewings: documents, walls and plumbing, electrics, heating, the neighbourhood. Progress is saved in your browser." },
      by: { title: "Чэк-ліст агляду кватэры перад арэндай: 29 пунктаў",
        desc: "Інтэрактыўны чэк-ліст: што праверыць на аглядзе — дакументы, сцены і сантэхніка, электрыка, ацяпленне, раён. Прагрэс захоўваецца ў браўзеры." },
    } },
  { slug: "phrases", icon: "message-circle", type: "phrases", dictKey: "cellPhrasesT",
    seo: {
      ru: { title: "Фразы по-польски для переписки с владельцем квартиры",
        desc: "8 готовых сообщений на польском: отклик на объявление, вопросы перед просмотром, торг, жалоба на поломку, уведомление о выезде. Копируйте и отправляйте." },
      pl: { title: "Gotowe wiadomości do właściciela mieszkania",
        desc: "8 gotowych wiadomości: odpowiedź na ogłoszenie, pytania przed oglądaniem, negocjacja ceny, zgłoszenie usterki, wypowiedzenie umowy. Skopiuj i wyślij." },
      ua: { title: "Фрази польською для листування з власником квартири",
        desc: "8 готових повідомлень польською: відгук на оголошення, питання перед оглядом, торг, скарга на поломку, повідомлення про виїзд. Копіюйте й надсилайте." },
      en: { title: "Ready-made Polish messages to a landlord",
        desc: "8 ready messages in Polish: replying to a listing, questions before a viewing, price negotiation, reporting a fault, a move-out notice. Copy and send." },
      by: { title: "Фразы па-польску для перапіскі з гаспадаром кватэры",
        desc: "8 гатовых паведамленняў на польскай: водгук на аб'яву, пытанні перад аглядам, торг, скарга на паломку, паведамленне пра выезд. Капіруйце і адпраўляйце." },
    } },
  { slug: "koszty", icon: "calculator", type: "koszty", dictKey: "cellKosztyT",
    seo: {
      ru: { title: "Калькулятор аренды: сколько нужно денег на заезд в Польше",
        desc: "Реальная стоимость аренды: czynsz, administracyjny, media, кауция и комиссия агента — сколько нужно при заезде и сколько выходит в месяц." },
      pl: { title: "Kalkulator wprowadzki — ile pieniędzy potrzeba na start",
        desc: "Realny koszt najmu: czynsz, czynsz administracyjny, media, kaucja i prowizja pośrednika — ile potrzeba na wprowadzkę i ile wychodzi miesięcznie." },
      ua: { title: "Калькулятор оренди: скільки грошей треба на заїзд у Польщі",
        desc: "Реальна вартість оренди: czynsz, administracyjny, media, кауція та комісія агента — скільки треба при заїзді і скільки виходить на місяць." },
      en: { title: "Poland move-in cost calculator",
        desc: "The real cost of renting: rent, building fee, utilities, deposit and agent's fee — how much cash you need up front and the true monthly cost." },
      by: { title: "Калькулятар арэнды: колькі трэба грошай на пераезд у Польшчы",
        desc: "Рэальны кошт арэнды: czynsz, administracyjny, media, кауцыя і камісія агента — колькі трэба пры пераездзе і колькі выходзіць на месяц." },
    } },
];

const GUIDES_HUB = {
  ru: { title: "Гайды для арендатора жилья в Польше — Kwadrat PL",
    desc: "Бесплатные гайды: кауция, договор аренды, najem okazjonalny, чек-лист осмотра, фразы для владельца, калькулятор заезда.",
    h1: "Гайды для арендатора", lead: "7 бесплатных гайдов от Kwadrat PL — то, что реально пригождается при съёме жилья в Польше." },
  pl: { title: "Poradniki dla najemcy w Polsce — Kwadrat PL",
    desc: "Darmowe poradniki: kaucja, umowa najmu, najem okazjonalny, checklista oględzin, gotowe wiadomości, kalkulator wprowadzki.",
    h1: "Poradniki dla najemcy", lead: "7 darmowych poradników od Kwadrat PL — to, co naprawdę przydaje się przy wynajmie mieszkania w Polsce." },
  ua: { title: "Гайди для орендаря житла в Польщі — Kwadrat PL",
    desc: "Безкоштовні гайди: кауція, договір оренди, najem okazjonalny, чек-лист огляду, фрази для власника, калькулятор заїзду.",
    h1: "Гайди для орендаря", lead: "7 безкоштовних гайдів від Kwadrat PL — те, що реально стає в пригоді при оренді житла в Польщі." },
  en: { title: "Renter's guides for Poland — Kwadrat PL",
    desc: "Free guides: deposit, rental contract, najem okazjonalny, viewing checklist, landlord messages, move-in calculator.",
    h1: "Renter's guides", lead: "7 free guides from Kwadrat PL — the stuff that actually helps when renting a flat in Poland." },
  by: { title: "Гайды для арандатара жылля ў Польшчы — Kwadrat PL",
    desc: "Бясплатныя гайды: кауцыя, дамова арэнды, najem okazjonalny, чэк-ліст агляду, фразы для гаспадара, калькулятар пераезду.",
    h1: "Гайды для арандатара", lead: "7 бясплатных гайдаў ад Kwadrat PL — тое, што рэальна спатрэбіцца пры арэндзе жылля ў Польшчы." },
};

// ── города: локатив ("в Варшаве"/"w Warszawie") + маркетинговый лид + FAQ ────
const CITY_IN = {
  warszawa:  { ru: "в Варшаве",    pl: "w Warszawie",   ua: "у Варшаві",   by: "у Варшаве",   en: "in Warsaw" },
  krakow:    { ru: "в Кракове",    pl: "w Krakowie",    ua: "у Кракові",   by: "у Кракаве",   en: "in Kraków" },
  wroclaw:   { ru: "во Вроцлаве",  pl: "we Wrocławiu",  ua: "у Вроцлаві",  by: "ва Уроцлаве", en: "in Wrocław" },
  gdansk:    { ru: "в Гданьске",   pl: "w Gdańsku",     ua: "у Гданську",  by: "у Гданьску",  en: "in Gdańsk" },
  poznan:    { ru: "в Познани",    pl: "w Poznaniu",    ua: "у Познані",   by: "у Познані",   en: "in Poznań" },
  lodz:      { ru: "в Лодзи",      pl: "w Łodzi",       ua: "у Лодзі",     by: "у Лодзі",     en: "in Łódź" },
  zakopane:  { ru: "в Закопане",   pl: "w Zakopanem",   ua: "у Закопане",  by: "у Закапане",  en: "in Zakopane" },
  bialystok: { ru: "в Белостоке",  pl: "w Białymstoku", ua: "у Білостоку", by: "у Беластоку", en: "in Białystok" },
};

const CITY_LEAD = {
  warszawa: {
    ru: "Варшава — столица и крупнейший рынок аренды в Польше: сюда едут работать в корпорациях, IT и на международных проектах, а Мокотув и Воля забиты офисами. Здесь самый широкий выбор квартир и комнат, но и самые высокие цены — особенно в Śródmieście. Правобережная Прага и спальные районы вроде Bemowo и Ursynów дешевле при похожих 20–30 минутах до центра метро или трамваем.",
    pl: "Warszawa to stolica i największy rynek najmu w Polsce: przyciąga pracą w korporacjach, IT i projektach międzynarodowych, a Mokotów i Wola są pełne biur. Tu największy wybór mieszkań i pokoi, ale i najwyższe ceny — zwłaszcza w Śródmieściu. Prawobrzeżna Praga i dzielnice sypialniane jak Bemowo czy Ursynów są tańsze przy podobnym, 20–30-minutowym dojeździe metrem lub tramwajem.",
    ua: "Варшава — столиця і найбільший ринок оренди в Польщі: сюди їдуть працювати в корпораціях, IT та міжнародних проєктах, а Мокотув і Воля забиті офісами. Тут найширший вибір квартир і кімнат, але й найвищі ціни — особливо в Śródmieście. Правобережна Прага та спальні райони на кшталт Bemowo й Ursynów дешевші за схожих 20–30 хвилин до центру метро чи трамваєм.",
    by: "Варшава — сталіца і найбуйнейшы рынак арэнды ў Польшчы: сюды едуць працаваць у карпарацыях, IT і на міжнародных праектах, а Мокатув і Воля забітыя офісамі. Тут самы шырокі выбар кватэр і пакояў, але і самыя высокія цэны — асабліва ў Śródmieście. Правабярэжная Прага і спальныя раёны накшталт Bemowo і Ursynów танней пры падобных 20–30 хвілінах да цэнтра метро ці трамваем.",
    en: "Warsaw is Poland's capital and its biggest rental market: people move here for corporate, IT and international jobs, and Mokotów and Wola are packed with offices. It has the widest choice of flats and rooms — and the highest prices, especially in Śródmieście. Praga across the river and residential districts like Bemowo or Ursynów cost less for a similar 20–30-minute commute by metro or tram." },
  krakow: {
    ru: "Краков — историческая столица Малопольши и крупнейший студенческий город страны: Ягеллонский университет и десятки вузов держат спрос на комнаты и небольшие квартиры круглый год. Старый город и Казимеж — туристический центр с высокими ценами, зато Nowa Huta и Podgórze Duchackie дают нормальную квартиру заметно дешевле при удобном трамвайном сообщении.",
    pl: "Kraków to historyczna stolica Małopolski i największe miasto studenckie w kraju: Uniwersytet Jagielloński i dziesiątki uczelni utrzymują popyt na pokoje i małe mieszkania cały rok. Stare Miasto i Kazimierz to centrum turystyczne z wysokimi cenami, za to Nowa Huta i Podgórze Duchackie dają normalne mieszkanie wyraźnie taniej przy dobrym połączeniu tramwajowym.",
    ua: "Краків — історична столиця Малопольщі і найбільше студентське місто країни: Ягеллонський університет і десятки вишів тримають попит на кімнати й невеликі квартири цілий рік. Старе місто і Казімеж — туристичний центр із високими цінами, натомість Nowa Huta й Podgórze Duchackie дають нормальну квартиру помітно дешевше при зручному трамвайному сполученні.",
    by: "Кракаў — гістарычная сталіца Малапольшчы і найбуйнейшы студэнцкі горад краіны: Ягелонскі ўніверсітэт і дзясяткі ВНУ трымаюць попыт на пакоі і невялікія кватэры круглы год. Стары горад і Казімеж — турыстычны цэнтр з высокімі цэнамі, затое Nowa Huta і Podgórze Duchackie даюць звычайную кватэру прыкметна танней пры зручным трамвайным злучэнні.",
    en: "Kraków is Małopolska's historic capital and Poland's biggest student city: the Jagiellonian University and dozens of other schools keep demand for rooms and small flats high year-round. The Old Town and Kazimierz are the touristy, pricey core, while Nowa Huta and Podgórze Duchackie offer a normal flat for noticeably less with an easy tram ride in." },
  wroclaw: {
    ru: "Вроцлав — один из главных IT- и аутсорс-хабов Польши: здесь офисы Nokia, HP, Google и десятков других компаний, плюс сильный студенческий сектор. Город на Одре быстро растёт, международное сообщество большое, а рынок аренды подвижный — новые объявления появляются каждый день в Krzyki, Fabryczna и Śródmieście.",
    pl: "Wrocław to jeden z głównych hubów IT i outsourcingu w Polsce: biura Nokii, HP, Google i dziesiątek innych firm, plus silny sektor studencki. Miasto nad Odrą szybko się rozwija, społeczność międzynarodowa jest duża, a rynek najmu żywy — nowe ogłoszenia pojawiają się codziennie w Krzykach, na Fabrycznej i w Śródmieściu.",
    ua: "Вроцлав — один із головних IT- та аутсорс-хабів Польщі: тут офіси Nokia, HP, Google і десятків інших компаній, плюс сильний студентський сектор. Місто на Одрі швидко росте, міжнародна спільнота велика, а ринок оренди рухливий — нові оголошення з'являються щодня в Krzyki, на Fabryczna і в Śródmieście.",
    by: "Уроцлаў — адзін з галоўных IT- і аўтсорс-хабаў Польшчы: тут офісы Nokia, HP, Google і дзясяткаў іншых кампаній, плюс моцны студэнцкі сектар. Горад на Одры хутка расце, міжнародная супольнасць вялікая, а рынак арэнды рухавы — новыя аб'явы з'яўляюцца штодня ў Krzyki, Fabryczna і Śródmieście.",
    en: "Wrocław is one of Poland's main IT and outsourcing hubs, home to Nokia, HP, Google and dozens of other offices, plus a strong student scene. The city on the Oder is growing fast, its international community is large, and the rental market moves quickly — new listings appear daily in Krzyki, Fabryczna and Śródmieście." },
  gdansk: {
    ru: "Гданьск — часть Труймяста вместе с Сопотом и Гдыней, побережье Балтики, судостроение и растущий IT-сектор. Летом спрос подскакивает из-за туристов и посуточной аренды, зимой рынок спокойнее и выгоднее. Śródmieście и Wrzeszcz ближе к морю и дороже, спальные районы вроде Chełm и Przymorze — доступнее.",
    pl: "Gdańsk to część Trójmiasta razem z Sopotem i Gdynią, wybrzeże Bałtyku, przemysł stoczniowy i rosnący sektor IT. Latem popyt skacze przez turystów i najem krótkoterminowy, zimą rynek jest spokojniejszy i korzystniejszy. Śródmieście i Wrzeszcz są bliżej morza i droższe, dzielnice sypialniane jak Chełm czy Przymorze — tańsze.",
    ua: "Гданськ — частина Труймяста разом із Сопотом і Гдинею, узбережжя Балтики, суднобудування та зростаючий IT-сектор. Влітку попит підскакує через туристів і подобову оренду, взимку ринок спокійніший і вигідніший. Śródmieście і Wrzeszcz ближче до моря й дорожчі, спальні райони на кшталт Chełm і Przymorze — доступніші.",
    by: "Гданьск — частка Труймяста разам з Сопатам і Гдыняй, узбярэжжа Балтыкі, суднабудаванне і растучы IT-сектар. Улетку попыт рэзка расце праз турыстаў і пасутачную арэнду, узімку рынак спакайнейшы і выгаднейшы. Śródmieście і Wrzeszcz бліжэй да мора і даражэйшыя, спальныя раёны накшталт Chełm і Przymorze — даступнейшыя.",
    en: "Gdańsk is part of the Tri-City alongside Sopot and Gdynia, on the Baltic coast, with shipbuilding and a growing IT sector. Demand spikes in summer with tourists and short-term rentals, while winter is calmer and cheaper. Śródmieście and Wrzeszcz sit closer to the sea and cost more; residential areas like Chełm or Przymorze are more affordable." },
  poznan: {
    ru: "Познань — деловой и логистический центр Великопольши, город международных ярмарок MTP и крупный студенческий центр с ганзейской архитектурой в центре. Рынок аренды спокойнее, чем в Варшаве или Кракове, без резких сезонных скачков цен — комнату или квартиру можно снять быстро в любое время года.",
    pl: "Poznań to centrum biznesowe i logistyczne Wielkopolski, miasto targów międzynarodowych MTP i duży ośrodek akademicki z hanzeatycką architekturą w centrum. Rynek najmu jest spokojniejszy niż w Warszawie czy Krakowie, bez gwałtownych sezonowych skoków cen — pokój lub mieszkanie można wynająć szybko o każdej porze roku.",
    ua: "Познань — діловий і логістичний центр Великопольщі, місто міжнародних ярмарків MTP і великий студентський центр із ганзейською архітектурою в центрі. Ринок оренди спокійніший, ніж у Варшаві чи Кракові, без різких сезонних стрибків цін — кімнату або квартиру можна зняти швидко в будь-яку пору року.",
    by: "Познань — дзелавы і лагістычны цэнтр Вялікапольшчы, горад міжнародных кірмашоў MTP і буйны студэнцкі цэнтр з ганзейскай архітэктурай у цэнтры. Рынак арэнды спакайнейшы, чым у Варшаве ці Кракаве, без рэзкіх сезонных скачкоў цэн — пакой ці кватэру можна зняць хутка ў любую пару года.",
    en: "Poznań is Wielkopolska's business and logistics hub, home to the international MTP trade fairs and a large student population, with Hanseatic-style architecture downtown. Its rental market is calmer than Warsaw's or Kraków's, without sharp seasonal price swings — a room or flat can usually be rented quickly any time of year." },
  lodz: {
    ru: "Лодзь — город киношколы (её закончили Полански и Кесьлёвский) и бывшая текстильная столица Польши, которая последние годы активно перестраивается: Manufaktura и центр обновляются, растёт IT-сектор. Аренда здесь заметно дешевле, чем в Варшаве и Кракове, при хорошем железнодорожном сообщении с обеими столицами.",
    pl: "Łódź to miasto Szkoły Filmowej (jej absolwentami są Polański i Kieślowski) i była stolica włókiennictwa w Polsce, która ostatnie lata mocno się przebudowuje: Manufaktura i centrum się odnawiają, rośnie sektor IT. Najem jest tu wyraźnie tańszy niż w Warszawie czy Krakowie, przy dobrym połączeniu kolejowym z obiema stolicami.",
    ua: "Лодзь — місто кіношколи (її закінчили Полянскі й Кесльовський) і колишня текстильна столиця Польщі, яка останніми роками активно перебудовується: Manufaktura і центр оновлюються, зростає IT-сектор. Оренда тут помітно дешевша, ніж у Варшаві й Кракові, при хорошому залізничному сполученні з обома столицями.",
    by: "Лодзь — горад кінашколы (яе скончылі Поляньскі і Кес'лёўскі) і былая тэкстыльная сталіца Польшчы, якая апошнія гады актыўна перабудоўваецца: Manufaktura і цэнтр абнаўляюцца, расце IT-сектар. Арэнда тут прыкметна таннейшая, чым у Варшаве і Кракаве, пры добрым чыгуначным злучэнні з абедзвюма сталіцамі.",
    en: "Łódź is home to the famous Film School (alumni include Polanski and Kieślowski) and was once Poland's textile capital — it's been rebuilding fast in recent years, with Manufaktura and the city centre renewed and a growing IT sector. Rents here are noticeably lower than in Warsaw or Kraków, with good rail links to both capitals." },
  zakopane: {
    ru: "Закопане — туристическая столица у подножия Татр: горнолыжный сезон зимой и трекинг летом держат спрос на короткую и посуточную аренду весь год. Центр и Krupówki — самые дорогие и туристические, а Olcza, Bystre и Harenda дают более спокойное и доступное жильё в двух шагах от гор.",
    pl: "Zakopane to turystyczna stolica u podnóża Tatr: sezon narciarski zimą i trekking latem utrzymują popyt na najem krótkoterminowy przez cały rok. Centrum i Krupówki są najdroższe i najbardziej turystyczne, a Olcza, Bystre czy Harenda dają spokojniejsze i tańsze lokum o krok od gór.",
    ua: "Закопане — туристична столиця біля підніжжя Татр: гірськолижний сезон узимку і трекінг улітку тримають попит на коротку й подобову оренду цілий рік. Центр і Krupówki — найдорожчі й найтуристичніші, а Olcza, Bystre й Harenda дають спокійніше і доступніше житло за крок від гір.",
    by: "Закапанэ — турыстычная сталіца ля падножжа Татраў: горналыжны сезон узімку і трэкінг улетку трымаюць попыт на кароткую і пасутачную арэнду цэлы год. Цэнтр і Krupówki — самыя дарагія і турыстычныя, а Olcza, Bystre ці Harenda даюць спакайнейшае і даступнейшае жыллё за крок ад гор.",
    en: "Zakopane is the tourist capital at the foot of the Tatra mountains: the winter ski season and summer hiking keep demand for short and daily rentals high all year. The centre and Krupówki are the priciest, most touristy spots, while Olcza, Bystre or Harenda offer quieter, more affordable places a step from the mountains." },
  bialystok: {
    ru: "Белосток — крупнейший город Подляского воеводства у восточной границы, спокойный и заметно доступнее по цене, чем крупные польские мегаполисы. Университеты и медколледж держат стабильный студенческий спрос, а близость к Беларуси и Литве делает город удобной базой для тех, кто ищет тихий и бюджетный вариант.",
    pl: "Białystok to największe miasto województwa podlaskiego przy wschodniej granicy, spokojne i wyraźnie tańsze niż duże polskie metropolie. Uczelnie i uniwersytet medyczny utrzymują stabilny popyt studencki, a bliskość Białorusi i Litwy czyni miasto wygodną bazą dla tych, którzy szukają cichej i budżetowej opcji.",
    ua: "Білосток — найбільше місто Підляського воєводства біля східного кордону, спокійне і помітно доступніше за ціною, ніж великі польські мегаполіси. Університети й медколедж тримають стабільний студентський попит, а близькість до Білорусі й Литви робить місто зручною базою для тих, хто шукає тихий і бюджетний варіант.",
    by: "Беласток — найбуйнейшы горад Падляшскага ваяводства ля ўсходняй мяжы, спакойны і прыкметна даступнейшы па цане, чым буйныя польскія мегаполісы. Універсітэты і медкаледж трымаюць стабільны студэнцкі попыт, а блізкасць да Беларусі і Літвы робіць горад зручнай базай для тых, хто шукае ціхі і бюджэтны варыянт.",
    en: "Białystok is the largest city in Podlaskie voivodeship on Poland's eastern border — calm and noticeably cheaper than the big Polish metros. Its universities and medical college keep steady student demand, and its closeness to Belarus and Lithuania makes it a convenient base for anyone after a quiet, budget-friendly option." },
};

const CITY_SEO = {
  ru: { title: (inCity) => `Аренда квартир и комнат ${inCity} — Kwadrat PL`,
    desc: (inCity) => `Квартиры и комнаты в аренду ${inCity}: свежие объявления с ${CLAIMS.ru.src} в одном Telegram-боте, без дублей. Новые приходят в чат, у каждого — оценка цены. Бесплатно.`,
    h1: (inCity) => `Аренда жилья ${inCity}`, districts: "Районы", faqTitle: "Частые вопросы" },
  pl: { title: (inCity) => `Wynajem mieszkań i pokoi ${inCity} — Kwadrat PL`,
    desc: (inCity) => `Mieszkania i pokoje na wynajem ${inCity}: świeże ogłoszenia z ${CLAIMS.pl.src} w jednym bocie Telegram, bez duplikatów. Nowe trafiają na czat, każde z oceną ceny. Za darmo.`,
    h1: (inCity) => `Wynajem mieszkań ${inCity}`, districts: "Dzielnice", faqTitle: "Najczęstsze pytania" },
  ua: { title: (inCity) => `Оренда квартир і кімнат ${inCity} — Kwadrat PL`,
    desc: (inCity) => `Квартири й кімнати в оренду ${inCity}: свіжі оголошення з ${CLAIMS.ua.src} в одному Telegram-боті, без дублів. Нові приходять у чат, у кожного — оцінка ціни. Безкоштовно.`,
    h1: (inCity) => `Оренда житла ${inCity}`, districts: "Райони", faqTitle: "Часті запитання" },
  en: { title: (inCity) => `Flats and rooms for rent ${inCity} — Kwadrat PL`,
    desc: (inCity) => `Flats and rooms for rent ${inCity}: fresh listings from ${CLAIMS.en.src} in one Telegram bot, no duplicates. New ones land in your chat, each with a fair-price check. Free.`,
    h1: (inCity) => `Renting a home ${inCity}`, districts: "Districts", faqTitle: "FAQ" },
  by: { title: (inCity) => `Арэнда кватэр і пакояў ${inCity} — Kwadrat PL`,
    desc: (inCity) => `Кватэры і пакоі ў арэнду ${inCity}: свежыя аб'явы з ${CLAIMS.by.src} у адным Telegram-боце, без дублікатаў. Новыя прыходзяць у чат, у кожнай — ацэнка цаны. Бясплатна.`,
    h1: (inCity) => `Арэнда жылля ${inCity.replace(/^у /, "ў ")}`, districts: "Раёны", faqTitle: "Частыя пытанні" },
};

function cityFaq(lang, inCity) {
  const T = {
    ru: [
      ["Сколько стоит аренда квартиры {c}?", "Цены зависят от района, площади и типа жилья — комната стоит меньше квартиры, а центр дороже окраин. Бот показывает у каждого объявления бейдж «ниже/выше рынка района» на основе собранных данных, так что справедливую цену видно сразу, без ручного сравнения."],
      ["Как быстро появляются новые объявления {c}?", `Объявления с ${CLAIMS.ru.src} обновляются ${CLAIMS.ru.fresh}. Подпишитесь на свой поиск в боте — и новые квартиры и комнаты будут приходить в чат сами.`],
      ["Можно ли снять комнату {c}, а не всю квартиру?", "Да. Бот собирает отдельно квартиры на долгий срок и комнаты во всех 8 городах. Выберите в поиске тип «Комната» — и в ленте останутся только комнаты."],
    ],
    pl: [
      ["Ile kosztuje wynajem mieszkania {c}?", "Ceny zależą od dzielnicy, metrażu i typu lokum — pokój kosztuje mniej niż mieszkanie, a centrum drożej niż peryferie. Bot pokazuje przy każdym ogłoszeniu znacznik „poniżej/powyżej rynku dzielnicy” na podstawie zebranych danych, więc uczciwą cenę widać od razu, bez ręcznego porównywania."],
      ["Jak szybko pojawiają się nowe ogłoszenia {c}?", `Ogłoszenia z ${CLAIMS.pl.src} odświeżamy ${CLAIMS.pl.fresh}. Zasubskrybuj swoje wyszukiwanie w bocie — nowe mieszkania i pokoje same trafią na czat.`],
      ["Czy można wynająć pokój {c}, a nie całe mieszkanie?", "Tak, bot zbiera osobno mieszkania na dłużej i pokoje we wszystkich 8 miastach. W ustawieniach wyszukiwania wybierzesz odpowiedni typ lokum."],
    ],
    ua: [
      ["Скільки коштує оренда квартири {c}?", "Ціни залежать від району, площі й типу житла — кімната коштує менше за квартиру, а центр дорожче за околиці. Бот показує біля кожного оголошення бейдж «нижче/вище ринку району» на основі зібраних даних, тож справедливу ціну видно одразу, без ручного порівняння."],
      ["Як швидко з'являються нові оголошення {c}?", `Оголошення з ${CLAIMS.ua.src} оновлюються ${CLAIMS.ua.fresh}. Підпишіться на свій пошук у боті — і нові квартири та кімнати надходитимуть у чат самі.`],
      ["Чи можна орендувати кімнату {c}, а не всю квартиру?", "Так, бот збирає окремо квартири на тривалий строк і кімнати в усіх 8 містах. У налаштуваннях пошуку можна вибрати потрібний тип житла."],
    ],
    en: [
      ["How much does renting a flat cost {c}?", "Prices depend on the district, size and type of home — a room costs less than a flat, and the centre costs more than the outskirts. The bot shows a below/above district-market badge on every listing based on its own data, so you can spot a fair price instantly."],
      ["How fast do new listings appear {c}?", `Listings from ${CLAIMS.en.src} are refreshed ${CLAIMS.en.fresh}. Subscribe to your search in the bot and new flats and rooms will reach your chat on their own.`],
      ["Can I rent a room {c} instead of a whole flat?", "Yes — the bot tracks long-term flats and rooms separately across all 8 cities. Pick the type you want in the search filters."],
    ],
    by: [
      ["Колькі каштуе арэнда кватэры {c}?", "Цэны залежаць ад раёна, плошчы і тыпу жылля — пакой каштуе менш за кватэру, а цэнтр даражэй за ўскраіны. Бот паказвае каля кожнай аб'явы бэйдж «ніжэй/вышэй рынку раёна» на аснове сабраных даных, так што справядлівую цану відаць адразу, без ручнога параўнання."],
      ["Як хутка з'яўляюцца новыя аб'явы {c}?", `Аб'явы з ${CLAIMS.by.src} абнаўляюцца ${CLAIMS.by.fresh}. Падпішыцеся на свой пошук у боце — і новыя кватэры і пакоі будуць прыходзіць у чат самі.`],
      ["Ці можна зняць пакой {c}, а не ўсю кватэру?", "Так, бот збірае асобна кватэры на доўгі тэрмін і пакоі па ўсіх 8 гарадах. У наладах пошуку можна выбраць патрэбны тып жылля."],
    ],
  };
  return (T[lang] || T.ru).map(([q, a]) => ({ q: q.replace("{c}", inCity), a: a.replace("{c}", inCity) }));
}

// CITIES (районы) — единый источник webapp/js/core.js, как CITY_NAMES выше
const CITY_DISTRICTS = (() => {
  const core = readFileSync(join(__dirname, "..", "..", "webapp", "js", "core.js"), "utf8");
  const m = core.match(/var CITIES = (\{[\s\S]*?\n  \});/);
  if (!m) throw new Error("CITY_DISTRICTS: не нашёл CITIES в webapp/js/core.js");
  return new Function("return " + m[1])();
})();

// ── общий «каркас» для гайдов и городских страниц ───────────────────────────
function altLinksAt(pathSuffix) {
  const links = LANGS.map((l) => `<link rel="alternate" hreflang="${l.hreflang}" href="${url(l.path + pathSuffix)}">`);
  links.push(`<link rel="alternate" hreflang="x-default" href="${url(pathSuffix)}">`);
  return links.join("\n");
}

function langSwitcherAt(currentCode, pathSuffix) {
  return LANGS.map((l) => {
    const on = l.code === currentCode;
    const label = l.code.toUpperCase();
    return on
      ? `<span class="lang on" aria-current="true">${label}</span>`
      : `<a class="lang" href="${url(l.path + pathSuffix)}" hreflang="${l.hreflang}">${label}</a>`;
  }).join("");
}

const CHROME_CSS = `
:root{
  color-scheme:light dark;
  --bg:#F2F2F7; --bg2:#ffffff; --card:#ffffff; --border:rgba(60,60,67,.29);
  --text:#000000; --muted:#6c6c70; --accent:#229ED9; --accent2:#1b8ec2; --link:#166a94;
  --radius:20px; --radius-sm:14px; --maxw:820px; --shadow:none;
  --nav-bg:rgba(242,242,247,.78);
}
@media (prefers-color-scheme:dark){
  :root{ --bg:#000000; --bg2:#1c1c1e; --card:#1c1c1e; --border:rgba(84,84,88,.65);
    --text:#ffffff; --muted:#8e8e93; --accent:#3aaee0; --accent2:#54baea; --link:#3aaee0;
    --nav-bg:rgba(0,0,0,.72); }
}
*,*::before,*::after{ box-sizing:border-box; -webkit-tap-highlight-color:transparent }
html{ scroll-behavior:smooth; -webkit-text-size-adjust:100% }
body{ margin:0; background:var(--bg); color:var(--text); line-height:1.5;
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji";
  -webkit-font-smoothing:antialiased }
a{ color:inherit; text-decoration:none }
h1,h2,h3{ line-height:1.16; text-wrap:balance; margin:0; letter-spacing:-.02em }
p{ margin:0 }
.wrap{ max-width:var(--maxw); margin:0 auto; padding:0 20px }
.ico{ width:22px; height:22px; stroke-width:1.75 }
.top{ position:sticky; top:0; z-index:10; background:var(--nav-bg);
  backdrop-filter:saturate(180%) blur(20px); -webkit-backdrop-filter:saturate(180%) blur(20px);
  border-bottom:.5px solid var(--border) }
.top .wrap{ display:flex; align-items:center; gap:16px; height:56px; max-width:1040px }
.brand{ display:flex; align-items:center; gap:9px; font-weight:700; font-size:17px; letter-spacing:-.01em }
.brand .mark{ width:32px; height:32px; border-radius:9px; display:inline-block; object-fit:contain }
.langs{ margin-left:auto; display:flex; gap:2px; background:var(--bg); padding:2px; border-radius:9px }
.lang{ font-size:13px; font-weight:600; color:var(--muted); padding:5px 9px; border-radius:7px;
  display:inline-flex; align-items:center; justify-content:center; min-height:30px; min-width:34px; transition:background .15s ease,color .15s ease }
.lang:hover{ color:var(--text) }
.lang.on{ color:var(--text); background:var(--card); box-shadow:0 1px 2.5px rgba(0,0,0,.13), 0 0 0 .5px rgba(0,0,0,.03) }
@media (prefers-color-scheme:dark){ .lang.on{ box-shadow:0 1px 2.5px rgba(0,0,0,.45) } }
.top .cta{ display:none }
@media(min-width:720px){ .top .cta{ display:inline-flex } }
.btn{ display:inline-flex; align-items:center; gap:8px; font-weight:590; font-size:17px;
  padding:13px 24px; border-radius:999px; background:var(--accent); color:#fff;
  transition:transform .12s ease, opacity .12s ease; white-space:nowrap; border:0; cursor:pointer;
  font-family:inherit }
.btn:hover{ background:var(--accent2) }
.btn:active{ transform:scale(.96); opacity:.85 }
.btn svg{ width:19px; height:19px }
.btn.sm{ font-size:14px; padding:9px 16px }
.btn.ghost{ background:var(--bg2); color:var(--link); border:.5px solid var(--border) }
.btn.ghost:hover{ background:var(--card) }
main{ padding:32px 0 60px }
.crumb{ font-size:13px; color:var(--muted); margin-bottom:18px; display:flex; gap:6px; flex-wrap:wrap }
.crumb a{ color:var(--link) }
.art-h1{ font-size:clamp(26px,4.6vw,36px); font-weight:750; letter-spacing:-.025em; margin-bottom:10px }
.art-updated{ color:var(--muted); font-size:12.5px; margin-bottom:14px }
.art-lead{ color:var(--muted); font-size:16px; margin-bottom:8px }
.art-cta{ margin:22px 0 28px; display:flex; flex-wrap:wrap; gap:12px; align-items:center }
/* гайды — Settings-стиль: плоские сгруппированные блоки, hairline-бордер, без тени */
.gsec{ background:var(--card); border:.5px solid var(--border); border-radius:var(--radius-sm);
  padding:20px 22px; box-shadow:var(--shadow); margin-bottom:12px }
.gsec .h2{ font-size:18px; font-weight:650; letter-spacing:-.015em; margin-bottom:10px }
.gp{ font-size:15px; line-height:1.6; margin:0 0 10px; color:var(--text) }
.gp:last-child{ margin-bottom:0 }
.gl{ font-size:15px; line-height:1.6; margin:0 0 10px; padding-left:22px; color:var(--text) }
.gl li{ margin-bottom:7px }
.gwarn{ background:color-mix(in srgb, #ff9f0a 14%, transparent); border:.5px solid color-mix(in srgb, #ff9f0a 40%, transparent);
  border-radius:var(--radius-sm); padding:12px 16px; font-size:14px; margin-top:10px }
.gtpl{ margin-top:12px }
.gtpl-label{ font-size:12px; color:var(--muted); text-transform:uppercase; letter-spacing:.04em; margin-bottom:6px; font-weight:600 }
.gtpl-box{ position:relative; background:var(--bg); border:.5px solid var(--border); border-radius:var(--radius-sm); overflow:hidden }
.gtpl pre{ margin:0; padding:16px; white-space:pre-wrap; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:13px; line-height:1.55 }
.gtpl .btn{ margin:0 16px 16px }
.foot-note{ color:var(--muted); font-size:13px; text-align:center; margin:26px 0 0 }
.breakdown.rooms .row:last-child{ font-weight:inherit }
.ptab{ width:100%; border-collapse:collapse; font-size:14.5px; font-variant-numeric:tabular-nums }
.ptab th{ text-align:left; font-size:12px; color:var(--muted); font-weight:600; padding:6px 0; border-bottom:.5px solid var(--border) }
.ptab td{ padding:9px 0; border-bottom:.5px solid var(--border) }
.ptab tr:last-child td{ border-bottom:0 }
.ptab .num{ text-align:right; padding-left:10px; white-space:nowrap }
/* checklist — рядок Reminders-стиля: круглый чекбокс с галочкой вместо системного */
.prog{ display:flex; align-items:center; gap:12px; margin-bottom:16px }
.prog .meter{ flex:1; height:6px; border-radius:99px; background:var(--bg); overflow:hidden }
.prog .meter i{ display:block; height:100%; background:var(--accent); width:0; transition:width .25s ease }
.prog .pct{ font-weight:650; font-size:14px; min-width:40px; text-align:right; color:var(--muted); font-variant-numeric:tabular-nums }
.chk{ display:flex; align-items:flex-start; gap:12px; padding:11px 0; border-bottom:.5px solid var(--border);
  cursor:pointer; font-size:15px; line-height:1.45 }
.chk:last-child{ border-bottom:0 }
.chk input{ appearance:none; -webkit-appearance:none; margin-top:1px; width:22px; height:22px; border-radius:50%;
  border:1.5px solid var(--border); background:var(--card); flex:0 0 auto; position:relative; cursor:pointer;
  transition:background .15s ease, border-color .15s ease }
.chk input:checked{ background:var(--accent); border-color:var(--accent) }
.chk input:checked::after{ content:""; position:absolute; left:50%; top:45%; width:5px; height:9px;
  border-right:2px solid #fff; border-bottom:2px solid #fff; transform:translate(-50%,-50%) rotate(45deg) }
.chk.on span{ color:var(--muted); text-decoration:line-through }
/* koszty — истинный сегмент-контрол и поля ввода в стиле iOS-форм */
.frow3{ display:flex; gap:12px; margin-bottom:14px; flex-wrap:wrap }
.frow3 .fcol{ flex:1 1 140px }
.flabel{ display:block; font-size:12.5px; font-weight:600; color:var(--muted); margin-bottom:6px }
.finput{ width:100%; padding:11px 13px; border-radius:10px; border:.5px solid var(--border);
  background:var(--bg); color:var(--text); font-size:16px; font-family:inherit }
.seg{ display:flex; gap:2px; background:var(--bg); padding:2px; border-radius:10px }
.seg button{ flex:1; padding:9px 6px; border-radius:8px; border:0; background:transparent;
  color:var(--text); font-weight:590; font-size:13.5px; cursor:pointer; font-family:inherit;
  transition:background .15s ease, box-shadow .15s ease }
.seg button.active{ background:var(--card); box-shadow:0 1px 2.5px rgba(0,0,0,.13), 0 0 0 .5px rgba(0,0,0,.03) }
@media (prefers-color-scheme:dark){ .seg button.active{ box-shadow:0 1px 2.5px rgba(0,0,0,.45) } }
.res{ text-align:center; padding:16px 0 }
.res .big{ font-size:30px; font-weight:700; color:var(--accent); font-variant-numeric:tabular-nums }
.res .lbl{ font-size:12px; color:var(--muted); text-transform:uppercase; letter-spacing:.04em; margin-bottom:4px }
.breakdown .row{ display:flex; justify-content:space-between; padding:9px 0; border-bottom:.5px solid var(--border); font-size:14.5px }
.breakdown .row:last-child{ border-bottom:0; font-weight:650 }
/* phrases */
.tr-label{ font-size:12px; color:var(--muted); text-transform:uppercase; letter-spacing:.03em; margin:10px 0 4px; font-weight:600 }
.tr-text{ font-style:italic; color:var(--muted) }
/* guides hub + city chips/faq */
.grid2{ display:grid; grid-template-columns:1fr; gap:10px }
@media(min-width:640px){ .grid2{ grid-template-columns:1fr 1fr } }
.hcard{ display:flex; gap:14px; align-items:flex-start; background:var(--card); border:.5px solid var(--border);
  border-radius:var(--radius-sm); padding:18px; box-shadow:var(--shadow); transition:transform .12s ease, opacity .12s ease; color:inherit }
.hcard:active{ transform:scale(.98); opacity:.8 }
.hcard .ico-wrap{ flex:0 0 auto; display:inline-flex; width:38px; height:38px; border-radius:10px; align-items:center; justify-content:center;
  color:var(--accent); background:color-mix(in srgb,var(--accent) 12%,transparent) }
.hcard h3{ font-size:15.5px; font-weight:600; margin-bottom:4px; letter-spacing:-.01em }
.hcard p{ font-size:13.5px; color:var(--muted); line-height:1.4 }
.chips{ display:flex; flex-wrap:wrap; gap:9px; margin:18px 0 30px }
.chip{ font-weight:590; font-size:14px; background:var(--card); border:.5px solid var(--border); padding:9px 16px; border-radius:999px }
.sec-h{ font-size:clamp(19px,2.8vw,23px); font-weight:700; letter-spacing:-.017em; margin:32px 0 12px }
.faq-list{ background:var(--card); border:.5px solid var(--border); border-radius:var(--radius-sm); overflow:hidden }
.faq{ border-bottom:.5px solid var(--border) }
.faq:last-child{ border-bottom:0 }
.faq summary{ cursor:pointer; padding:14px 18px; font-weight:590; font-size:15px; list-style:none;
  display:flex; justify-content:space-between; align-items:center; gap:12px }
.faq summary::-webkit-details-marker{ display:none }
.faq summary::after{ content:""; flex:none; width:8px; height:8px; margin-right:2px;
  border-right:1.6px solid var(--muted); border-bottom:1.6px solid var(--muted);
  transform:rotate(-45deg); transition:transform .18s ease }
.faq[open] summary::after{ transform:rotate(45deg) }
.faq-a{ padding:0 18px 15px; color:var(--muted); font-size:14px }
footer{ border-top:.5px solid var(--border); padding:36px 0; margin-top:20px }
.foot-grid{ display:flex; flex-wrap:wrap; gap:24px; justify-content:space-between; align-items:flex-start; max-width:1040px; margin:0 auto; padding:0 20px }
.foot-about{ max-width:420px; color:var(--muted); font-size:13.5px }
.foot-about .brand{ margin-bottom:10px; color:var(--text) }
.foot-langs{ display:flex; gap:2px; flex-wrap:wrap; background:var(--bg); padding:2px; border-radius:9px; width:fit-content }
.foot-langs .lang{ border:0 }
.foot-legal{ margin-top:26px; color:var(--muted); font-size:12.5px; border-top:.5px solid var(--border); padding-top:18px; max-width:1040px; margin-left:auto; margin-right:auto; padding-left:20px; padding-right:20px }
`;

function chromeOpen(meta, { title, desc, canonical, altHtml, jsonLd }) {
  const ogAlt = LANGS.filter((l) => l.code !== meta.code)
    .map((l) => `<meta property="og:locale:alternate" content="${l.locale}">`).join("\n");
  const c = C[meta.code];
  return `<!DOCTYPE html>
<html lang="${meta.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">
${altHtml}
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#229ED9">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${url("og.png")}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${meta.locale}">
${ogAlt}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${url("og.png")}">
<script type="application/ld+json">${jsonLd}</script>
<style>${CHROME_CSS}</style>
</head>
<body>
<header class="top">
  <div class="wrap">
    <a class="brand" href="${url(meta.path)}" aria-label="${esc(SITE.name)}">
      <img class="mark" src="/logo.webp" alt="" width="34" height="34"> ${esc(SITE.name)}
    </a>
    <nav class="langs" aria-label="${esc(c.footLang)}">${langSwitcherAt(meta.code, meta._suffix || "")}</nav>
    <a class="btn sm cta" href="${SITE.bot}" rel="noopener">${Icons.svg("send")} Telegram</a>
  </div>
</header>
<main><div class="wrap">`;
}

function chromeClose(meta) {
  const c = C[meta.code];
  return `</div></main>
<footer>
  <div class="foot-grid">
    <div class="foot-about">
      <div class="brand"><img class="mark" src="/logo.webp" alt="" width="34" height="34"> ${esc(SITE.name)}</div>
      <p>${esc(c.footAbout)}</p>
    </div>
    <div>
      <div style="font-weight:700;margin-bottom:10px">${esc(c.footLang)}</div>
      <div class="foot-langs">${langSwitcherAt(meta.code, meta._suffix || "")}</div>
    </div>
  </div>
  <div class="foot-legal">© ${esc(SITE.name)} · ${esc(c.footRights)} · <a href="${url(meta.path + TOOL_SLUG)}" style="color:var(--link)">${esc(KW.DICT.locT[meta.code])}</a> · <a href="${url(meta.path + "privacy/")}" style="color:var(--link)">${esc(PRIVACY_LABEL[meta.code])}</a>${SITE.donate ? ` · <a href="${SITE.donate}" target="_blank" rel="noopener" style="color:var(--link)">${esc(c.donateCta)}</a>` : ""}</div>
</footer>
</body>
</html>
`;
}

// ── рендер контента гайдов ───────────────────────────────────────────────────
function pick2(obj, lang) { return (obj && (obj[lang] ?? obj.ru)) ?? ""; }

function renderGuideSections(sections, lang) {
  return (sections || []).map((sec) => {
    let out = '<div class="gsec">';
    if (sec.h) out += `<h2 class="h2">${sec.h}</h2>`;
    (sec.p || []).forEach((t) => { out += `<p class="gp">${t}</p>`; });
    if (sec.list) {
      const tag = sec.num ? "ol" : "ul";
      out += `<${tag} class="gl">${sec.list.map((i) => `<li>${i}</li>`).join("")}</${tag}>`;
    }
    if (sec.warn) out += `<div class="gwarn">⚠️ ${sec.warn}</div>`;
    if (sec.tpl) {
      out += `<div class="gtpl"><div class="gtpl-label">${esc(sec.tpl.label)}</div>
        <div class="gtpl-box"><pre>${esc(sec.tpl.text)}</pre>
        <button type="button" class="btn sm ghost" onclick="navigator.clipboard.writeText(this.previousElementSibling.innerText); this.textContent='✓'">${esc(pick2(KW.DICT.copyBtn, lang))}</button></div></div>`;
    }
    return out + "</div>";
  }).join("");
}

function renderChecklist(lang) {
  const { SUB, FOOT, GROUPS } = GSRC.checklist;
  const sub = pick2(SUB, lang);
  const foot = pick2(FOOT, lang);
  const groups = GROUPS.map((g, gi) => {
    const items = g.items.map((it, ii) => {
      const id = `${gi}.${ii}`;
      return `<label class="chk" data-id="${id}"><input type="checkbox" data-id="${id}"><span>${esc(pick2(it, lang))}</span></label>`;
    }).join("");
    return `<div class="gsec"><h2 class="h2">${esc(pick2(g.h, lang))}</h2>${items}</div>`;
  }).join("");
  const resetLabel = esc(pick2(KW.DICT.resetBtn, lang));
  const script = `
<script>
(function () {
  "use strict";
  var KEY = "kw_check";
  var state = {};
  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  var boxes = document.querySelectorAll(".chk input");
  function total() { return boxes.length; }
  function done() { return Object.keys(state).filter(function (k) { return state[k]; }).length; }
  function progress() {
    var pct = total() ? Math.round(done() / total() * 100) : 0;
    document.getElementById("bar").style.width = pct + "%";
    document.getElementById("pct").textContent = pct + "%";
  }
  boxes.forEach(function (cb) {
    var id = cb.dataset.id;
    cb.checked = !!state[id];
    if (cb.checked) cb.closest(".chk").classList.add("on");
    cb.addEventListener("change", function () {
      state[id] = cb.checked;
      localStorage.setItem(KEY, JSON.stringify(state));
      cb.closest(".chk").classList.toggle("on", cb.checked);
      progress();
    });
  });
  document.getElementById("chkReset").addEventListener("click", function () {
    state = {};
    localStorage.removeItem(KEY);
    boxes.forEach(function (cb) { cb.checked = false; cb.closest(".chk").classList.remove("on"); });
    progress();
  });
  progress();
})();
</script>`;
  return `<p class="art-lead">${esc(sub)}</p>
<div class="prog"><div class="meter"><i id="bar"></i></div><div class="pct" id="pct">0%</div></div>
${groups}
<button type="button" class="btn ghost" id="chkReset">${resetLabel}</button>
<p class="foot-note">${esc(foot)}</p>${script}`;
}

function renderPhrases(lang) {
  const { SUB, FOOT, PHRASES, TR_LABEL } = GSRC.phrases;
  const sub = pick2(SUB, lang);
  const foot = pick2(FOOT, lang);
  const cards = PHRASES.map((p) => {
    const note = pick2(p.n, lang);
    const tr = lang !== "pl" && p.tr ? pick2(p.tr, lang) : "";
    return `<div class="gsec">
      <h2 class="h2">${esc(pick2(p.t, lang))}</h2>
      ${note ? `<p class="gp" style="color:var(--muted)">${esc(note)}</p>` : ""}
      ${tr ? `<div class="tr-label">${esc(pick2(TR_LABEL, lang))}</div><p class="gp tr-text">${esc(tr)}</p>` : ""}
      <div class="gtpl-box"><pre>${esc(p.pl)}</pre>
      <button type="button" class="btn sm ghost" onclick="navigator.clipboard.writeText(this.previousElementSibling.innerText); this.textContent='✓'">${esc(pick2(KW.DICT.copyBtn, lang))}</button></div>
    </div>`;
  }).join("");
  return `<p class="art-lead">${esc(sub)}</p>${cards}<p class="foot-note">${esc(foot)}</p>`;
}

function renderKoszty(lang) {
  const L10N = GSRC.koszty.L10N;
  const t = (k) => esc(pick2(L10N[k], lang));
  const script = `
<script>
(function () {
  "use strict";
  var kMult = 1, pMult = 0;
  function val(id) { return +document.getElementById(id).value || 0; }
  function zl(n) { return n.toLocaleString("pl-PL") + " zł"; }
  function calc() {
    var czynsz = val("k_czynsz"), admin = val("k_admin"), media = val("k_media");
    var month = czynsz + admin + media;
    var kaucja = czynsz * kMult;
    var prow = Math.round(czynsz * pMult);
    var start = month + kaucja + prow;
    document.getElementById("k_startSum").textContent = month ? zl(start) : "—";
    document.getElementById("k_monthSum").textContent = month ? zl(month) : "—";
    document.getElementById("k_bd").innerHTML = month ?
      '<div class="row"><span>${t("firstMonth")}</span><b>' + zl(month) + "</b></div>" +
      '<div class="row"><span>${t("kaucjaRow")} (' + kMult + "×)</span><b>" + zl(kaucja) + "</b></div>" +
      (prow ? '<div class="row"><span>${t("prowRow")}</span><b>' + zl(prow) + "</b></div>" : "") +
      '<div class="row"><span>${t("totalRow")}</span><b>' + zl(start) + "</b></div>" : "";
  }
  ["k_czynsz", "k_admin", "k_media"].forEach(function (id) { document.getElementById(id).oninput = calc; });
  document.querySelectorAll("#k_segK button").forEach(function (b) {
    b.onclick = function () { kMult = +b.dataset.k; document.querySelectorAll("#k_segK button").forEach(function (x) { x.classList.toggle("active", x === b); }); calc(); };
  });
  document.querySelectorAll("#k_segP button").forEach(function (b) {
    b.onclick = function () { pMult = +b.dataset.p; document.querySelectorAll("#k_segP button").forEach(function (x) { x.classList.toggle("active", x === b); }); calc(); };
  });
  document.querySelector('#k_segK [data-k="1"]').classList.add("active");
  document.querySelector('#k_segP [data-p="0"]').classList.add("active");
  var q = +new URLSearchParams(location.search).get("czynsz");
  if (q > 0) document.getElementById("k_czynsz").value = Math.round(q);
  calc();
})();
</script>`;
  return `<p class="art-lead">${t("sub")}</p>
<div class="gsec">
  <div class="frow3">
    <div class="fcol"><label class="flabel">${t("czynsz")}</label><input class="finput" type="number" id="k_czynsz" placeholder="3000" min="0" step="100"></div>
    <div class="fcol"><label class="flabel">${t("admin")}</label><input class="finput" type="number" id="k_admin" placeholder="700" min="0" step="50"></div>
  </div>
  <div class="frow3">
    <div class="fcol"><label class="flabel">${t("media")}</label><input class="finput" type="number" id="k_media" placeholder="350" min="0" step="50"></div>
    <div class="fcol"><label class="flabel">${t("kaucja")}</label><div class="seg" id="k_segK"><button type="button" data-k="1">1×</button><button type="button" data-k="2">2×</button><button type="button" data-k="3">3×</button></div></div>
  </div>
  <div class="frow3">
    <div class="fcol"><label class="flabel">${t("prow")}</label><div class="seg" id="k_segP"><button type="button" data-p="0">${t("none")}</button><button type="button" data-p="0.5">50%</button><button type="button" data-p="1">100%</button></div></div>
  </div>
</div>
<div class="gsec">
  <div class="res"><div class="lbl">${t("start")}</div><div class="big" id="k_startSum">—</div></div>
  <div class="breakdown" id="k_bd"></div>
</div>
<div class="gsec">
  <div class="res" style="padding:8px 0"><div class="lbl">${t("monthly")}</div><div class="big" style="font-size:22px" id="k_monthSum">—</div></div>
</div>
<p class="foot-note">${t("foot")}</p>${script}`;
}

// ── страница гайда ───────────────────────────────────────────────────────────
function guidePage(meta, guide) {
  const lang = meta.code;
  const suffix = `guides/${guide.slug}/`;
  const seo = guide.seo[lang] || guide.seo.ru;
  const canonical = url(meta.path + suffix);
  const src = GSRC[guide.slug];
  const h1 = seo.h1 || pick2(KW.DICT[guide.dictKey], lang);
  let lead = "";
  let bodyInner = "";
  if (guide.type === "article") {
    const g = pickLang(src.GUIDE, lang);
    lead = g.sub || "";
    bodyInner = renderGuideSections(g.sections, lang);
  } else if (guide.type === "checklist") {
    bodyInner = renderChecklist(lang);
  } else if (guide.type === "phrases") {
    bodyInner = renderPhrases(lang);
  } else if (guide.type === "koszty") {
    bodyInner = renderKoszty(lang);
  }
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      ORG_NODE, WEBSITE_NODE,
      { "@type": "WebPage", "@id": canonical + "#webpage", url: canonical, name: seo.title,
        inLanguage: meta.hreflang, isPartOf: { "@id": SITE.domain + "/#website" },
        breadcrumb: { "@id": canonical + "#breadcrumb" } },
      { "@type": "Article", "@id": canonical + "#article", headline: h1, description: seo.desc,
        inLanguage: meta.hreflang, datePublished: GUIDE_PUBLISHED, dateModified: BUILD_DATE,
        url: canonical, mainEntityOfPage: { "@id": canonical + "#webpage" },
        image: { "@type": "ImageObject", url: url("og.png"), width: 1200, height: 630 },
        author: { "@id": SITE.domain + "/#org" }, publisher: { "@id": SITE.domain + "/#org" } },
      { "@type": "BreadcrumbList", "@id": canonical + "#breadcrumb", itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE.name, item: url(meta.path) },
        { "@type": "ListItem", position: 2, name: GUIDES_HUB[lang].h1, item: url(meta.path + "guides/") },
        { "@type": "ListItem", position: 3, name: h1, item: canonical },
      ] },
    ],
  });
  const chromeMeta = { ...meta, _suffix: suffix };
  return chromeOpen(chromeMeta, { title: seo.title, desc: seo.desc, canonical, altHtml: altLinksAt(suffix), jsonLd }) +
    `<div class="crumb"><a href="${url(meta.path)}">${esc(SITE.name)}</a> / <a href="${url(meta.path + "guides/")}">${esc(GUIDES_HUB[lang].h1)}</a> / <span>${esc(h1)}</span></div>
    <h1 class="art-h1">${esc(h1)}</h1>
    <p class="art-updated">${esc(UPDATED_LABEL[lang])}: <time datetime="${BUILD_DATE}">${BUILD_DATE}</time></p>
    ${lead ? `<p class="art-lead">${esc(lead)}</p>` : ""}
    <div class="art-cta"><a class="btn" href="${SITE.bot}" rel="noopener">${Icons.svg("send")} ${esc(C[lang].ctaPrimary)}</a></div>
    ${bodyInner}
    ${guide.type === "koszty" ? kosztyExplain(lang) : ""}
    <h2 class="sec-h">${esc(SEE_ALSO[lang].guides)}</h2>
    ${guideCards(meta, GUIDES.filter((g) => g.slug !== guide.slug))}
    <p style="margin-top:18px"><a href="${url(meta.path + "cities/")}" style="color:var(--link);font-weight:590">${esc(SEE_ALSO[lang].allCities)} →</a></p>` +
    chromeClose(chromeMeta);
}

// карточки гайдов (хаб + «читайте также» под каждым гайдом и на городах)
function guideCards(meta, list) {
  const lang = meta.code;
  return `<div class="grid2">${list.map((g) => {
    const src = GSRC[g.slug];
    let teaser = (g.seo[lang] || g.seo.ru).desc;
    if (g.type === "article") teaser = pickLang(src.GUIDE, lang).sub || teaser;
    else if (g.type === "checklist" || g.type === "phrases") teaser = pick2(src.SUB, lang) || teaser;
    else if (g.type === "koszty") teaser = pick2(src.L10N.sub, lang) || teaser;
    return `<a class="hcard" href="${url(meta.path + "guides/" + g.slug + "/")}">
      <span class="ico-wrap">${icon(g.icon)}</span>
      <span><h3>${esc((g.seo[lang] || g.seo.ru).h1 || pick2(KW.DICT[g.dictKey], lang))}</h3><p>${esc(teaser)}</p></span>
    </a>`;
  }).join("")}</div>`;
}

// подписи блоков перелинковки
const SEE_ALSO = {
  ru: { guides: "Читайте также", allCities: "Аренда по городам Польши", otherCities: "Другие города", cityGuides: "Перед арендой пригодится", cities: "Города" },
  ua: { guides: "Читайте також", allCities: "Оренда за містами Польщі", otherCities: "Інші міста", cityGuides: "Перед орендою знадобиться", cities: "Міста" },
  by: { guides: "Чытайце таксама", allCities: "Арэнда па гарадах Польшчы", otherCities: "Іншыя гарады", cityGuides: "Перад арэндай спатрэбіцца", cities: "Гарады" },
  pl: { guides: "Przeczytaj też", allCities: "Wynajem w miastach Polski", otherCities: "Inne miasta", cityGuides: "Przyda się przed wynajmem", cities: "Miasta" },
  en: { guides: "Read next", allCities: "Renting by city in Poland", otherCities: "Other cities", cityGuides: "Useful before you rent", cities: "Cities" },
};

// koszty: калькулятор считает в браузере — для людей и поисковиков даём
// статичный разбор статей расходов (факты те же, что в гайде по кауции)
const KOSZTY_EXPLAIN = {
  ru: { h: "Из чего складывается стоимость аренды", list: [
      "<b>Czynsz najmu</b> — плата владельцу за саму квартиру. Именно эту сумму пишут в объявлении крупно.",
      "<b>Czynsz administracyjny</b> — платёж управляющей компании или жилищному кооперативу: обслуживание дома, вывоз мусора, часто вода и отопление. Его нередко указывают мелко или как «+ opłaty» — уточняйте заранее.",
      "<b>Media</b> — электричество, газ, интернет, иногда вода и отопление по счётчикам. Зимой счёт заметно выше.",
      "<b>Kaucja</b> — возвратный залог, на практике один-два месячных платежа. По закону владелец возвращает его в течение месяца после выезда.",
      "<b>Prowizja</b> — комиссия агентства, если квартиру сдаёт посредник. Чаще всего это 50–100% месячной аренды, иногда плюс VAT." ],
    p: "При заезде обычно платят первый месяц, кауцию и комиссию, если она есть. Калькулятор выше считает эту сумму и реальный ежемесячный платёж — чтобы сравнивать объявления по полной цене, а не по цифре в заголовке." },
  ua: { h: "З чого складається вартість оренди", list: [
      "<b>Czynsz najmu</b> — плата власнику за саму квартиру. Саме цю суму пишуть в оголошенні великими цифрами.",
      "<b>Czynsz administracyjny</b> — платіж керуючій компанії або житловому кооперативу: обслуговування будинку, вивіз сміття, часто вода й опалення. Його нерідко вказують дрібно або як «+ opłaty» — уточнюйте заздалегідь.",
      "<b>Media</b> — електрика, газ, інтернет, іноді вода й опалення за лічильниками. Взимку рахунок помітно вищий.",
      "<b>Kaucja</b> — заставу повертають, на практиці це один-два місячні платежі. За законом власник повертає її протягом місяця після виїзду.",
      "<b>Prowizja</b> — комісія агентства, якщо квартиру здає посередник. Найчастіше це 50–100% місячної оренди, іноді плюс VAT." ],
    p: "При заїзді зазвичай платять перший місяць, кауцію і комісію, якщо вона є. Калькулятор вище рахує цю суму і реальний щомісячний платіж — щоб порівнювати оголошення за повною ціною, а не за цифрою в заголовку." },
  by: { h: "З чаго складаецца кошт арэнды", list: [
      "<b>Czynsz najmu</b> — плата гаспадару за саму кватэру. Менавіта гэтую суму пішуць у аб'яве буйна.",
      "<b>Czynsz administracyjny</b> — плацёж кіруючай кампаніі або жыллёваму кааператыву: абслугоўванне дома, вываз смецця, часта вада і ацяпленне. Яго нярэдка паказваюць дробна або як «+ opłaty» — удакладняйце загадзя.",
      "<b>Media</b> — электрычнасць, газ, інтэрнэт, часам вада і ацяпленне па лічыльніках. Узімку рахунак прыкметна вышэйшы.",
      "<b>Kaucja</b> — вяртальны заклад, на практыцы адзін-два месячныя плацяжы. Па законе гаспадар вяртае яго на працягу месяца пасля выезду.",
      "<b>Prowizja</b> — камісія агенцтва, калі кватэру здае пасярэднік. Часцей за ўсё гэта 50–100% месячнай арэнды, часам плюс VAT." ],
    p: "Пры заездзе звычайна плацяць першы месяц, кауцыю і камісію, калі яна ёсць. Калькулятар вышэй лічыць гэтую суму і рэальны штомесячны плацёж — каб параўноўваць аб'явы па поўнай цане, а не па лічбе ў загалоўку." },
  pl: { h: "Z czego składa się koszt najmu", list: [
      "<b>Czynsz najmu</b> — opłata dla właściciela za samo mieszkanie. To ta kwota, którą widać w ogłoszeniu największą czcionką.",
      "<b>Czynsz administracyjny</b> — opłata dla zarządcy albo spółdzielni: utrzymanie budynku, wywóz śmieci, często woda i ogrzewanie. Bywa podana drobnym drukiem albo jako „+ opłaty” — dopytaj wcześniej.",
      "<b>Media</b> — prąd, gaz, internet, czasem woda i ogrzewanie według liczników. Zimą rachunek jest wyraźnie wyższy.",
      "<b>Kaucja</b> — zwrotne zabezpieczenie, w praktyce jeden-dwa miesięczne czynsze. Zgodnie z ustawą właściciel zwraca ją w ciągu miesiąca od opróżnienia lokalu.",
      "<b>Prowizja</b> — wynagrodzenie biura, jeśli mieszkanie wynajmuje pośrednik. Najczęściej 50–100% miesięcznego czynszu, czasem plus VAT." ],
    p: "Przy wprowadzce zwykle płacisz pierwszy miesiąc, kaucję i prowizję, jeśli jest. Kalkulator powyżej liczy tę kwotę i realny koszt miesięczny — żeby porównywać ogłoszenia po pełnej cenie, a nie po liczbie z tytułu." },
  en: { h: "What renting really costs", list: [
      "<b>Czynsz najmu</b> — the rent paid to the owner for the flat itself. This is the big number in the listing.",
      "<b>Czynsz administracyjny</b> — the building fee paid to the management company or housing cooperative: maintenance, rubbish collection, often water and heating. It is often shown in small print or as “+ opłaty”, so ask up front.",
      "<b>Media</b> — electricity, gas, internet, sometimes water and heating by meter. Bills are noticeably higher in winter.",
      "<b>Kaucja</b> — a refundable deposit, in practice one or two months' rent. By law the owner returns it within a month after you move out.",
      "<b>Prowizja</b> — the agency fee if a broker lets the flat. Usually 50–100% of one month's rent, sometimes plus VAT." ],
    p: "On move-in you usually pay the first month, the deposit and the agency fee if there is one. The calculator above adds this up along with the real monthly cost, so you can compare listings by their full price rather than the number in the headline." },
};
function kosztyExplain(lang) {
  const k = KOSZTY_EXPLAIN[lang] || KOSZTY_EXPLAIN.ru;
  return `<div class="gsec" style="margin-top:12px"><h2 class="h2">${esc(k.h)}</h2>
    <ul class="gl">${k.list.map((i) => `<li>${i}</li>`).join("")}</ul>
    <p class="gp">${esc(k.p)}</p></div>`;
}

function guidesHubPage(meta) {
  const lang = meta.code;
  const hub = GUIDES_HUB[lang];
  const suffix = "guides/";
  const canonical = url(meta.path + suffix);
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      ORG_NODE, WEBSITE_NODE,
      { "@type": "CollectionPage", "@id": canonical + "#page", url: canonical, name: hub.title, description: hub.desc, inLanguage: meta.hreflang, dateModified: BUILD_DATE,
        isPartOf: { "@id": SITE.domain + "/#website" },
        mainEntity: { "@type": "ItemList", itemListElement: GUIDES.map((g, i) => ({
          "@type": "ListItem", position: i + 1, url: url(meta.path + "guides/" + g.slug + "/"),
          name: (g.seo[lang] || g.seo.ru).h1 || pick2(KW.DICT[g.dictKey], lang) })) } },
      { "@type": "BreadcrumbList", "@id": canonical + "#breadcrumb", itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE.name, item: url(meta.path) },
        { "@type": "ListItem", position: 2, name: hub.h1, item: canonical },
      ] },
    ],
  });
  const chromeMeta = { ...meta, _suffix: suffix };
  return chromeOpen(chromeMeta, { title: hub.title, desc: hub.desc, canonical, altHtml: altLinksAt(suffix), jsonLd }) +
    `<div class="crumb"><a href="${url(meta.path)}">${esc(SITE.name)}</a> / <span>${esc(hub.h1)}</span></div>
    <h1 class="art-h1">${esc(hub.h1)}</h1>
    <p class="art-lead">${esc(hub.lead)}</p>
    <div style="margin-top:22px">${guideCards(meta, GUIDES)}</div>
    <p style="margin-top:18px"><a href="${url(meta.path + "cities/")}" style="color:var(--link);font-weight:590">${esc(SEE_ALSO[lang].allCities)} →</a></p>` +
    chromeClose(chromeMeta);
}

// ── городская страница ───────────────────────────────────────────────────────
// подписи блока цен
const PRICE_UI = {
  ru: { title: "цены", h: (c) => `Цены на аренду ${c}`, month: "в месяц",
    flat: (p, n, ppm) => `Квартиры: медиана ${p} в месяц по ${n} объявлениям${ppm ? `, ${ppm} за м²` : ""}.`,
    room: (p, n) => `Комнаты: медиана ${p} по ${n} объявлениям.`,
    byRooms: "Квартиры по числу комнат", rooms: { "1": "1 комната", "2": "2 комнаты", "3+": "3 и больше" },
    byDist: "Квартиры по районам", th: ["Район", "Медиана", "zł/м²", "Объявлений"],
    note: (d, calc) => `Данные на ${d}: публичные объявления, которые собрал бот. Цена — как в объявлении; czynsz administracyjny и счета часто платятся отдельно, полную сумму покажет ${calc}.`,
    calc: "калькулятор заезда",
    none: (c) => `Пока объявлений ${c} слишком мало, чтобы показать надёжную медиану. Свежие варианты — в боте.`,
    faq: (d, c, f, r) => `По данным на ${d} медиана ${c}: ${f ? `квартира — ${f} в месяц` : ""}${f && r ? ", " : ""}${r ? `комната — ${r}` : ""}. ` },
  ua: { title: "ціни", h: (c) => `Ціни на оренду ${c}`, month: "на місяць",
    flat: (p, n, ppm) => `Квартири: медіана ${p} на місяць за ${n} оголошеннями${ppm ? `, ${ppm} за м²` : ""}.`,
    room: (p, n) => `Кімнати: медіана ${p} за ${n} оголошеннями.`,
    byRooms: "Квартири за кількістю кімнат", rooms: { "1": "1 кімната", "2": "2 кімнати", "3+": "3 і більше" },
    byDist: "Квартири за районами", th: ["Район", "Медіана", "zł/м²", "Оголошень"],
    note: (d, calc) => `Дані на ${d}: публічні оголошення, які зібрав бот. Ціна — як в оголошенні; czynsz administracyjny і рахунки часто сплачують окремо, повну суму покаже ${calc}.`,
    calc: "калькулятор заїзду",
    none: (c) => `Поки оголошень ${c} замало, щоб показати надійну медіану. Свіжі варіанти — у боті.`,
    faq: (d, c, f, r) => `За даними на ${d} медіана ${c}: ${f ? `квартира — ${f} на місяць` : ""}${f && r ? ", " : ""}${r ? `кімната — ${r}` : ""}. ` },
  by: { title: "цэны", h: (c) => `Цэны на арэнду ${c}`, month: "у месяц",
    flat: (p, n, ppm) => `Кватэры: медыяна ${p} у месяц па ${n} аб'явах${ppm ? `, ${ppm} за м²` : ""}.`,
    room: (p, n) => `Пакоі: медыяна ${p} па ${n} аб'явах.`,
    byRooms: "Кватэры па колькасці пакояў", rooms: { "1": "1 пакой", "2": "2 пакоі", "3+": "3 і больш" },
    byDist: "Кватэры па раёнах", th: ["Раён", "Медыяна", "zł/м²", "Аб'яў"],
    note: (d, calc) => `Даныя на ${d}: публічныя аб'явы, якія сабраў бот. Цана — як у аб'яве; czynsz administracyjny і рахункі часта плацяць асобна, поўную суму пакажа ${calc}.`,
    calc: "калькулятар пераезду",
    none: (c) => `Пакуль аб'яў ${c} замала, каб паказаць надзейную медыяну. Свежыя варыянты — у боце.`,
    faq: (d, c, f, r) => `Па даных на ${d} медыяна ${c}: ${f ? `кватэра — ${f} у месяц` : ""}${f && r ? ", " : ""}${r ? `пакой — ${r}` : ""}. ` },
  pl: { title: "ceny", h: (c) => `Ceny najmu ${c}`, month: "miesięcznie",
    flat: (p, n, ppm) => `Mieszkania: mediana ${p} miesięcznie z ${n} ogłoszeń${ppm ? `, ${ppm} za m²` : ""}.`,
    room: (p, n) => `Pokoje: mediana ${p} z ${n} ogłoszeń.`,
    byRooms: "Mieszkania według liczby pokoi", rooms: { "1": "1 pokój", "2": "2 pokoje", "3+": "3 i więcej" },
    byDist: "Mieszkania według dzielnic", th: ["Dzielnica", "Mediana", "zł/m²", "Ogłoszeń"],
    note: (d, calc) => `Dane na ${d}: publiczne ogłoszenia zebrane przez bota. Cena jak w ogłoszeniu; czynsz administracyjny i media często płaci się osobno, pełną kwotę pokaże ${calc}.`,
    calc: "kalkulator wprowadzki",
    none: (c) => `Na razie ogłoszeń ${c} jest za mało, by pokazać wiarygodną medianę. Świeże oferty czekają w bocie.`,
    faq: (d, c, f, r) => `Według danych na ${d} mediana ${c}: ${f ? `mieszkanie — ${f} miesięcznie` : ""}${f && r ? ", " : ""}${r ? `pokój — ${r}` : ""}. ` },
  en: { title: "prices", h: (c) => `Rent prices ${c}`, month: "a month",
    flat: (p, n, ppm) => `Flats: median ${p} a month across ${n} listings${ppm ? `, ${ppm} per m²` : ""}.`,
    room: (p, n) => `Rooms: median ${p} across ${n} listings.`,
    byRooms: "Flats by number of rooms", rooms: { "1": "1 room", "2": "2 rooms", "3+": "3 or more" },
    byDist: "Flats by district", th: ["District", "Median", "zł/m²", "Listings"],
    note: (d, calc) => `Data as of ${d}: public listings collected by the bot. Prices are as listed; the building fee (czynsz administracyjny) and utilities are often paid separately — the ${calc} shows the full amount.`,
    calc: "move-in calculator",
    none: (c) => `There aren't enough listings ${c} yet to show a reliable median. Fresh options are in the bot.`,
    faq: (d, c, f, r) => `As of ${d}, the median ${c} is ${f ? `${f} a month for a flat` : ""}${f && r ? " and " : ""}${r ? `${r} for a room` : ""}. ` },
};
const zl = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " zł";

function cityPriceBlock(meta, slug, inCity) {
  const lang = meta.code;
  const P = PRICE_UI[lang];
  const st = (CITY_STATS.cities || {})[slug];
  const head = `<h2 class="sec-h">${esc(P.h(inCity))}</h2>`;
  if (!st || !STATS_DATE) return head + `<p class="art-lead">${esc(P.none(inCity))}</p>`;
  const f = st.long, r = st.room;
  const lines = [];
  if (f) lines.push(esc(P.flat(zl(f.price), f.n, f.ppm ? zl(f.ppm) : null)));
  if (r) lines.push(esc(P.room(zl(r.price), r.n)));
  let html = head + `<div class="gsec">${lines.map((l) => `<p class="gp">${l}</p>`).join("")}`;
  const br = f && f.by_rooms ? Object.entries(f.by_rooms) : [];
  if (br.length) html += `<h3 class="h2" style="margin-top:14px">${esc(P.byRooms)}</h3><div class="breakdown rooms">${br.map(([k, v]) =>
    `<div class="row"><span>${esc(P.rooms[k] || k)} <span style="color:var(--muted)">· ${v.n}</span></span><b>${zl(v.price)}</b></div>`).join("")}</div>`;
  html += `</div>`;
  const dists = f && f.districts ? f.districts.slice(0, 10) : [];
  if (dists.length) html += `<div class="gsec"><h3 class="h2">${esc(P.byDist)}</h3>
    <table class="ptab"><thead><tr>${P.th.map((t, i) => `<th${i ? ' class="num"' : ""}>${esc(t)}</th>`).join("")}</tr></thead><tbody>${dists.map((d) =>
      `<tr><td>${esc(d.name)}</td><td class="num">${zl(d.price)}</td><td class="num">${d.ppm ? zl(d.ppm).replace(" zł", "") : "—"}</td><td class="num">${d.n}</td></tr>`).join("")}</tbody></table></div>`;
  const calc = `<a href="${url(meta.path + "guides/koszty/")}" style="color:var(--link)">${esc(P.calc)}</a>`;
  html += `<p class="foot-note" style="text-align:left;margin-top:4px">${esc(P.note(STATS_DATE_H, "\u0000")).replace("\u0000", calc)}</p>`;
  return html;
}

function cityPage(meta, slug) {
  const lang = meta.code;
  const suffix = `cities/${slug}/`;
  const canonical = url(meta.path + suffix);
  const inCity = CITY_IN[slug][lang];
  const name = CITY[slug][lang];
  const seo = CITY_SEO[lang];
  const st = (CITY_STATS.cities || {})[slug];
  const title = st && STATS_DATE ? seo.title(inCity).replace(" — Kwadrat PL", `: ${PRICE_UI[lang].title} — Kwadrat PL`) : seo.title(inCity);
  const desc = seo.desc(inCity);
  const h1 = seo.h1(inCity);
  const lead = CITY_LEAD[slug][lang];
  const districts = CITY_DISTRICTS[slug].districts;
  const chips = districts.map((d) => `<span class="chip">${esc(d)}</span>`).join("");
  const faq = cityFaq(lang, inCity);
  if (st && STATS_DATE && (st.long || st.room)) {
    faq[0].a = PRICE_UI[lang].faq(STATS_DATE_H, inCity, st.long && zl(st.long.price), st.room && zl(st.room.price)) + faq[0].a;
  }
  const faqHtml = faq.map((f, i) => `
    <details class="faq" id="faq-${i + 1}">
      <summary><span role="heading" aria-level="3">${esc(f.q)}</span></summary>
      <div class="faq-a">${esc(f.a)}</div>
    </details>`).join("");
  const sa = SEE_ALSO[lang];
  const otherCities = SITE.cities.filter((k) => k !== slug)
    .map((k) => `<a class="chip" href="${url(meta.path + "cities/" + k + "/")}">${esc(CITY[k][lang])}</a>`).join("");
  const cityGuides = GUIDES.filter((g) => ["kaucja", "umowa", "scam", "checklist"].includes(g.slug));
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      ORG_NODE, WEBSITE_NODE,
      { "@type": "WebPage", "@id": canonical + "#webpage", url: canonical, name: title, description: desc,
        inLanguage: meta.hreflang, dateModified: BUILD_DATE, about: { "@type": "City", name },
        isPartOf: { "@id": SITE.domain + "/#website" }, breadcrumb: { "@id": canonical + "#breadcrumb" } },
      { "@type": "FAQPage", "@id": canonical + "#faq", inLanguage: meta.hreflang,
        mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      { "@type": "BreadcrumbList", "@id": canonical + "#breadcrumb", itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE.name, item: url(meta.path) },
        { "@type": "ListItem", position: 2, name: sa.cities, item: url(meta.path + "cities/") },
        { "@type": "ListItem", position: 3, name, item: canonical },
      ] },
    ],
  });
  const chromeMeta = { ...meta, _suffix: suffix };
  return chromeOpen(chromeMeta, { title, desc, canonical, altHtml: altLinksAt(suffix), jsonLd }) +
    `<div class="crumb"><a href="${url(meta.path)}">${esc(SITE.name)}</a> / <a href="${url(meta.path + "cities/")}">${esc(sa.cities)}</a> / <span>${esc(name)}</span></div>
    <h1 class="art-h1">${esc(h1)}</h1>
    <p class="art-lead">${esc(lead)}</p>
    <div class="art-cta"><a class="btn" href="${SITE.bot}" rel="noopener">${Icons.svg("send")} ${esc(C[lang].ctaPrimary)}</a></div>
    ${TOOL_PAGES[slug] ? `<p style="margin:-6px 0 20px">📍 <a href="${url(meta.path + TOOL_PAGES[slug].slug)}" style="color:var(--link)">${esc(TOOL_PAGES[slug].texts[lang].h1)}</a></p>` : ""}
    ${cityPriceBlock(meta, slug, inCity)}
    <h2 class="sec-h">${esc(seo.districts)}</h2>
    <div class="chips">${chips}</div>
    <h2 class="sec-h">${esc(seo.faqTitle)}</h2>
    <div class="faq-list">${faqHtml}</div>
    <h2 class="sec-h">${esc(sa.cityGuides)}</h2>
    ${guideCards(meta, cityGuides)}
    <h2 class="sec-h">${esc(sa.otherCities)}</h2>
    <div class="chips">${otherCities}</div>` +
    chromeClose(chromeMeta);
}

// ── раздел «Города» (/cities/) — хаб, чтобы города не висели только на главной ──
const CITIES_HUB = {
  ru: { title: "Аренда квартир и комнат в городах Польши — Kwadrat PL",
    desc: "Аренда жилья в 8 городах Польши: Варшава, Краков, Вроцлав, Гданьск, Познань, Лодзь, Закопане, Белосток. Особенности рынка, районы и свежие объявления в Telegram.",
    h1: "Аренда жилья по городам Польши",
    lead: "У каждого города свой рынок аренды: где-то решают студенты, где-то офисы и IT, где-то туристический сезон. Выберите город — на странице особенности местного рынка, районы и ответы на частые вопросы, а свежие объявления ждут в боте." },
  ua: { title: "Оренда квартир і кімнат у містах Польщі — Kwadrat PL",
    desc: "Оренда житла у 8 містах Польщі: Варшава, Краків, Вроцлав, Гданськ, Познань, Лодзь, Закопане, Білосток. Особливості ринку, райони та свіжі оголошення в Telegram.",
    h1: "Оренда житла за містами Польщі",
    lead: "У кожного міста свій ринок оренди: десь вирішують студенти, десь офіси й IT, десь туристичний сезон. Оберіть місто — на сторінці особливості місцевого ринку, райони й відповіді на часті запитання, а свіжі оголошення чекають у боті." },
  by: { title: "Арэнда кватэр і пакояў у гарадах Польшчы — Kwadrat PL",
    desc: "Арэнда жылля ў 8 гарадах Польшчы: Варшава, Кракаў, Уроцлаў, Гданьск, Познань, Лодзь, Закапанэ, Беласток. Асаблівасці рынку, раёны і свежыя аб'явы ў Telegram.",
    h1: "Арэнда жылля па гарадах Польшчы",
    lead: "У кожнага горада свой рынак арэнды: недзе вырашаюць студэнты, недзе офісы і IT, недзе турыстычны сезон. Выберыце горад — на старонцы асаблівасці мясцовага рынку, раёны і адказы на частыя пытанні, а свежыя аб'явы чакаюць у боце." },
  pl: { title: "Wynajem mieszkań i pokoi w miastach Polski — Kwadrat PL",
    desc: "Wynajem w 8 miastach Polski: Warszawa, Kraków, Wrocław, Gdańsk, Poznań, Łódź, Zakopane, Białystok. Specyfika rynku, dzielnice i świeże ogłoszenia w Telegramie.",
    h1: "Wynajem mieszkań w miastach Polski",
    lead: "Każde miasto ma swój rynek najmu: gdzieś rządzą studenci, gdzieś biura i IT, gdzieś sezon turystyczny. Wybierz miasto — znajdziesz tam specyfikę lokalnego rynku, dzielnice i odpowiedzi na częste pytania, a świeże ogłoszenia czekają w bocie." },
  en: { title: "Flats and rooms for rent in Polish cities — Kwadrat PL",
    desc: "Renting in 8 Polish cities: Warsaw, Kraków, Wrocław, Gdańsk, Poznań, Łódź, Zakopane, Białystok. Local market notes, districts and fresh listings on Telegram.",
    h1: "Renting a home in Polish cities",
    lead: "Every city has its own rental market: students drive some, offices and IT drive others, and in some it's the tourist season. Pick a city to see how the local market works, its districts and answers to common questions — fresh listings are waiting in the bot." },
};

function citiesHubPage(meta) {
  const lang = meta.code;
  const hub = CITIES_HUB[lang];
  const suffix = "cities/";
  const canonical = url(meta.path + suffix);
  const firstSentence = (t) => (t.match(/^.*?[.!?](\s|$)/) || [t])[0].trim();
  const cards = SITE.cities.map((k) => `<a class="hcard" href="${url(meta.path + "cities/" + k + "/")}">
      <span class="ico-wrap">${icon("map-pin")}</span>
      <span><h3>${esc(CITY[k][lang])}</h3><p>${esc(firstSentence(CITY_LEAD[k][lang]))}</p></span>
    </a>`).join("");
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      ORG_NODE, WEBSITE_NODE,
      { "@type": "CollectionPage", "@id": canonical + "#page", url: canonical, name: hub.title, description: hub.desc,
        inLanguage: meta.hreflang, dateModified: BUILD_DATE, isPartOf: { "@id": SITE.domain + "/#website" },
        mainEntity: { "@type": "ItemList", itemListElement: SITE.cities.map((k, i) => ({
          "@type": "ListItem", position: i + 1, url: url(meta.path + "cities/" + k + "/"), name: CITY[k][lang] })) } },
      { "@type": "BreadcrumbList", "@id": canonical + "#breadcrumb", itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE.name, item: url(meta.path) },
        { "@type": "ListItem", position: 2, name: SEE_ALSO[lang].cities, item: canonical },
      ] },
    ],
  });
  const chromeMeta = { ...meta, _suffix: suffix };
  return chromeOpen(chromeMeta, { title: hub.title, desc: hub.desc, canonical, altHtml: altLinksAt(suffix), jsonLd }) +
    `<div class="crumb"><a href="${url(meta.path)}">${esc(SITE.name)}</a> / <span>${esc(SEE_ALSO[lang].cities)}</span></div>
    <h1 class="art-h1">${esc(hub.h1)}</h1>
    <p class="art-lead">${esc(hub.lead)}</p>
    <div class="art-cta"><a class="btn" href="${SITE.bot}" rel="noopener">${Icons.svg("send")} ${esc(C[lang].ctaPrimary)}</a></div>
    <div class="grid2">${cards}</div>
    <h2 class="sec-h">${esc(SEE_ALSO[lang].cityGuides)}</h2>
    ${guideCards(meta, GUIDES.filter((g) => ["kaucja", "umowa", "scam", "koszty"].includes(g.slug)))}` +
    chromeClose(chromeMeta);
}

// ── 404: свой вместо стандартного Vercel, на всех языках сразу ──────────────
function notFoundPage() {
  const T = { ru: "Страница не найдена", ua: "Сторінку не знайдено", by: "Старонка не знойдзена", pl: "Nie znaleziono strony", en: "Page not found" };
  const links = LANGS.map((l) => `<li><a href="${url(l.path)}">${esc(T[l.code])} — ${esc(SITE.name)} (${l.code.toUpperCase()})</a></li>`).join("");
  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>404 — ${esc(SITE.name)}</title>
<meta name="robots" content="noindex">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<style>${CHROME_CSS}
.nf{ padding:72px 0 }
.nf h1{ font-size:clamp(28px,5vw,40px); font-weight:750; margin-bottom:12px }
.nf ul{ list-style:none; padding:0; margin:22px 0 28px; display:grid; gap:10px }
.nf li a{ color:var(--link); font-weight:590; display:inline-block; padding:6px 0 }
</style>
</head>
<body>
<main><div class="wrap nf">
  <h1>404</h1>
  <p class="art-lead">${LANGS.map((l) => esc(T[l.code])).join(" · ")}</p>
  <ul>${links}</ul>
  <a class="btn" href="${SITE.bot}" rel="noopener">${Icons.svg("send")} Telegram</a>
</div></main>
</body>
</html>
`;
}

// ── инструмент «Оценка локации» (Варшава + Краков) ──────────────────────────
// Живой веб-инструмент на статическом сайте: страница ходит в API бота на VPS
// (CORS-allowlist kwadratpl.pl на бэке). UI-строки — из словаря Mini App
// (KW.DICT.loc*/k*/verdict*/cat*, single source), SEO-тексты — здесь.
// Варшавский slug исторический (проиндексирован, не менять); Краков — своя
// страница со своими текстами: другой транспортный каркас (метро нет,
// трамваи+SKA) и свой SEO-угол (зимний смог → FAQ про штраф GIOŚ).
const TOOL_SLUG = "ocena-lokalizacji/";
const TOOL_KRK_SLUG = "ocena-lokalizacji-krakow/";
const TOOL = {
  ru: {
    title: "Оценка локации в Варшаве — проверь адрес бесплатно",
    btn: "Оценить адрес бесплатно",
    desc: "Введи адрес в Варшаве и получи балл 0–100 за транспорт, магазины, школы и зелёные зоны. Ближайшие объекты с расстояниями. Бесплатно и без регистрации.",
    h1: "Оценка локации в Варшаве",
    lead: "Введи адрес или тапни точку на карте — покажем, насколько удобно там жить: общий балл 0–100 и разбор по транспорту, инфраструктуре, школам и зелени, с ближайшими объектами и расстояниями.",
    cta: `Ищешь квартиру или комнату в Варшаве? Бот покажет свежие объявления с ${CLAIMS.ru.src} — с оценкой цены, анти-скам-фильтром и уведомлениями.`,
    faq: [
      { q: "Как считается оценка?", a: "Мы смотрим реальные объекты вокруг адреса: станции метро и SKM, остановки, магазины, аптеки, школы, детские сады и парки. Балл каждой категории складывается из близости и количества объектов, итог — взвешенная сумма, в которой провал одной категории заметно снижает результат. Данные: OpenStreetMap и Google." },
      { q: "В каких городах работает оценка?", a: "В Варшаве и Кракове. Другие города Польши добавим позже — а бот Kwadrat PL уже ищет жильё в 8 городах." },
      { q: "Насколько точны данные?", a: "Карты обновляются с задержкой: новый магазин или садик мог ещё не попасть в данные. Оценка — ориентир для сравнения адресов между собой, а не абсолютная истина." },
    ],
  },
  ua: {
    title: "Оцінка локації у Варшаві — перевір адресу безкоштовно",
    btn: "Оцінити адресу безкоштовно",
    desc: "Введи адресу у Варшаві та отримай бал 0–100 за транспорт, магазини, школи й зелені зони. Найближчі об'єкти з відстанями. Безкоштовно й без реєстрації.",
    h1: "Оцінка локації у Варшаві",
    lead: "Введи адресу або тапни точку на карті — покажемо, наскільки зручно там жити: загальний бал 0–100 і розбір за транспортом, інфраструктурою, школами та зеленню, з найближчими об'єктами й відстанями.",
    cta: `Шукаєш квартиру чи кімнату у Варшаві? Бот покаже свіжі оголошення з ${CLAIMS.ua.src} — з оцінкою ціни, анти-скам-фільтром і сповіщеннями.`,
    faq: [
      { q: "Як рахується оцінка?", a: "Ми дивимося реальні об'єкти навколо адреси: станції метро та SKM, зупинки, магазини, аптеки, школи, садки й парки. Бал кожної категорії складається з близькості та кількості об'єктів, підсумок — зважена сума, де провал однієї категорії помітно знижує результат. Дані: OpenStreetMap і Google." },
      { q: "У яких містах працює оцінка?", a: "У Варшаві та Кракові. Інші міста Польщі додамо пізніше — а бот Kwadrat PL уже шукає житло у 8 містах." },
      { q: "Наскільки точні дані?", a: "Карти оновлюються із затримкою: новий магазин чи садок міг ще не потрапити в дані. Оцінка — орієнтир для порівняння адрес між собою, а не абсолютна істина." },
    ],
  },
  by: {
    title: "Ацэнка лакацыі ў Варшаве — правер адрас бясплатна",
    btn: "Ацаніць адрас бясплатна",
    desc: "Увядзі адрас у Варшаве і атрымай бал 0–100 за транспарт, крамы, школы і зялёныя зоны. Найбліжэйшыя аб'екты з адлегласцямі. Бясплатна і без рэгістрацыі.",
    h1: "Ацэнка лакацыі ў Варшаве",
    lead: "Увядзі адрас або тапні кропку на карце — пакажам, наколькі зручна там жыць: агульны бал 0–100 і разбор па транспарце, інфраструктуры, школах і зеляніне, з найбліжэйшымі аб'ектамі і адлегласцямі.",
    cta: `Шукаеш кватэру ці пакой у Варшаве? Бот пакажа свежыя аб'явы з ${CLAIMS.by.src} — з ацэнкай цаны, анты-скам-фільтрам і апавяшчэннямі.`,
    faq: [
      { q: "Як лічыцца ацэнка?", a: "Мы глядзім рэальныя аб'екты вакол адраса: станцыі метро і SKM, прыпынкі, крамы, аптэкі, школы, садкі і паркі. Бал кожнай катэгорыі складаецца з блізкасці і колькасці аб'ектаў, вынік — узважаная сума, дзе правал адной катэгорыі прыкметна зніжае вынік. Даныя: OpenStreetMap і Google." },
      { q: "У якіх гарадах працуе ацэнка?", a: "У Варшаве і Кракаве. Іншыя гарады Польшчы дадамо пазней — а бот Kwadrat PL ужо шукае жыллё ў 8 гарадах." },
      { q: "Наколькі дакладныя даныя?", a: "Карты абнаўляюцца з затрымкай: новая крама ці садок мог яшчэ не трапіць у даныя. Ацэнка — арыенцір для параўнання адрасоў паміж сабой, а не абсалютная ісціна." },
    ],
  },
  pl: {
    title: "Ocena lokalizacji w Warszawie — sprawdź adres za darmo",
    btn: "Oceń adres za darmo",
    desc: "Wpisz adres w Warszawie i zobacz wynik 0–100 za transport, sklepy, szkoły i tereny zielone. Najbliższe obiekty z odległościami. Za darmo i bez rejestracji.",
    h1: "Ocena lokalizacji w Warszawie",
    lead: "Wpisz adres albo stuknij punkt na mapie — pokażemy, jak wygodnie się tam mieszka: łączny wynik 0–100 i rozbicie na transport, infrastrukturę, szkoły i zieleń, z najbliższymi obiektami i odległościami.",
    cta: `Szukasz mieszkania lub pokoju w Warszawie? Bot pokaże świeże ogłoszenia z ${CLAIMS.pl.src} — z oceną ceny, filtrem anty-scam i powiadomieniami.`,
    faq: [
      { q: "Jak liczony jest wynik?", a: "Patrzymy na realne obiekty wokół adresu: stacje metra i SKM, przystanki, sklepy, apteki, szkoły, przedszkola i parki. Wynik każdej kategorii wynika z bliskości i liczby obiektów, a łączna ocena to suma ważona, w której słaba kategoria wyraźnie obniża rezultat. Dane: OpenStreetMap i Google." },
      { q: "Jakie miasta są obsługiwane?", a: "Warszawa i Kraków. Kolejne miasta dodamy później — a bot Kwadrat PL już teraz szuka mieszkań w 8 miastach." },
      { q: "Jak dokładne są dane?", a: "Mapy aktualizują się z opóźnieniem: nowy sklep czy przedszkole mogły jeszcze nie trafić do danych. Wynik to punkt odniesienia do porównywania adresów, nie absolutna prawda." },
    ],
  },
  en: {
    title: "Warsaw location score — check any address for free",
    btn: "Check an address for free",
    desc: "Enter a Warsaw address and get a 0–100 score for transit, shops, schools and green areas. Nearest places with distances. Free, no sign-up.",
    h1: "Warsaw location score",
    lead: "Enter an address or tap a point on the map — we'll show how liveable it is: an overall 0–100 score with a breakdown for transit, infrastructure, schools and greenery, plus the nearest places and distances.",
    cta: `Looking for a flat or room in Warsaw? The bot shows fresh listings from ${CLAIMS.en.src} — with price insights, an anti-scam filter and alerts.`,
    faq: [
      { q: "How is the score calculated?", a: "We look at real places around the address: metro and SKM stations, stops, shops, pharmacies, schools, kindergartens and parks. Each category score combines proximity and density, and the total is a weighted sum where one weak category clearly drags the result down. Data: OpenStreetMap and Google." },
      { q: "Which cities are supported?", a: "Warsaw and Kraków. More Polish cities will follow — and the Kwadrat PL bot already searches homes in 8 cities." },
      { q: "How accurate is the data?", a: "Maps update with a delay: a new shop or kindergarten may not be in the data yet. The score is a benchmark for comparing addresses, not absolute truth." },
    ],
  },
};

const TOOL_KRK = {
  ru: {
    title: "Оценка локации в Кракове — проверь адрес бесплатно",
    btn: "Оценить адрес бесплатно",
    desc: "Введи адрес в Кракове и получи балл 0–100 за транспорт, магазины, школы и зелёные зоны. Ближайшие объекты с расстояниями. Бесплатно и без регистрации.",
    h1: "Оценка локации в Кракове",
    lead: "Введи адрес или тапни точку на карте — покажем, насколько удобно там жить: общий балл 0–100 и разбор по транспорту, инфраструктуре, школам и зелени, с ближайшими объектами и расстояниями.",
    cta: `Ищешь квартиру или комнату в Кракове? Бот покажет свежие объявления с ${CLAIMS.ru.src} — с оценкой цены, анти-скам-фильтром и уведомлениями.`,
    faq: [
      { q: "Как считается оценка?", a: "Мы смотрим реальные объекты вокруг адреса: трамвайные остановки, железнодорожные станции (SKA), автобусы, магазины, аптеки, школы, детские сады и парки. Метро в Кракове нет, поэтому каркас транспорта — трамваи и электрички: без них высокий балл не набрать. Итог — взвешенная сумма, в которой провал одной категории заметно снижает результат. Данные: OpenStreetMap и Google." },
      { q: "Учитывается ли смог?", a: "Да. Текущий индекс качества воздуха ближайшей станции GIOŚ даёт штраф к общему баллу — для Кракова с его зимним смогом это особенно важно. Штраф показан отдельной строкой, а не спрятан в среднем." },
      { q: "В каких городах работает оценка?", a: "В Кракове и Варшаве. Другие города Польши добавим позже — а бот Kwadrat PL уже ищет жильё в 8 городах." },
      { q: "Насколько точны данные?", a: "Карты обновляются с задержкой: новый магазин или садик мог ещё не попасть в данные. Оценка — ориентир для сравнения адресов между собой, а не абсолютная истина." },
    ],
  },
  ua: {
    title: "Оцінка локації у Кракові — перевір адресу безкоштовно",
    btn: "Оцінити адресу безкоштовно",
    desc: "Введи адресу у Кракові та отримай бал 0–100 за транспорт, магазини, школи й зелені зони. Найближчі об'єкти з відстанями. Безкоштовно й без реєстрації.",
    h1: "Оцінка локації у Кракові",
    lead: "Введи адресу або тапни точку на карті — покажемо, наскільки зручно там жити: загальний бал 0–100 і розбір за транспортом, інфраструктурою, школами та зеленню, з найближчими об'єктами й відстанями.",
    cta: `Шукаєш квартиру чи кімнату у Кракові? Бот покаже свіжі оголошення з ${CLAIMS.ua.src} — з оцінкою ціни, анти-скам-фільтром і сповіщеннями.`,
    faq: [
      { q: "Як рахується оцінка?", a: "Ми дивимося реальні об'єкти навколо адреси: трамвайні зупинки, залізничні станції (SKA), автобуси, магазини, аптеки, школи, садки й парки. Метро у Кракові немає, тому каркас транспорту — трамваї та електрички: без них високий бал не набрати. Підсумок — зважена сума, де провал однієї категорії помітно знижує результат. Дані: OpenStreetMap і Google." },
      { q: "Чи враховується смог?", a: "Так. Поточний індекс якості повітря найближчої станції GIOŚ дає штраф до загального балу — для Кракова з його зимовим смогом це особливо важливо. Штраф показано окремим рядком, а не сховано в середньому." },
      { q: "У яких містах працює оцінка?", a: "У Кракові та Варшаві. Інші міста Польщі додамо пізніше — а бот Kwadrat PL уже шукає житло у 8 містах." },
      { q: "Наскільки точні дані?", a: "Карти оновлюються із затримкою: новий магазин чи садок міг ще не потрапити в дані. Оцінка — орієнтир для порівняння адрес між собою, а не абсолютна істина." },
    ],
  },
  by: {
    title: "Ацэнка лакацыі ў Кракаве — правер адрас бясплатна",
    btn: "Ацаніць адрас бясплатна",
    desc: "Увядзі адрас у Кракаве і атрымай бал 0–100 за транспарт, крамы, школы і зялёныя зоны. Найбліжэйшыя аб'екты з адлегласцямі. Бясплатна і без рэгістрацыі.",
    h1: "Ацэнка лакацыі ў Кракаве",
    lead: "Увядзі адрас або тапні кропку на карце — пакажам, наколькі зручна там жыць: агульны бал 0–100 і разбор па транспарце, інфраструктуры, школах і зеляніне, з найбліжэйшымі аб'ектамі і адлегласцямі.",
    cta: `Шукаеш кватэру ці пакой у Кракаве? Бот пакажа свежыя аб'явы з ${CLAIMS.by.src} — з ацэнкай цаны, анты-скам-фільтрам і апавяшчэннямі.`,
    faq: [
      { q: "Як лічыцца ацэнка?", a: "Мы глядзім рэальныя аб'екты вакол адраса: трамвайныя прыпынкі, чыгуначныя станцыі (SKA), аўтобусы, крамы, аптэкі, школы, садкі і паркі. Метро ў Кракаве няма, таму каркас транспарту — трамваі і электрычкі: без іх высокі бал не набраць. Вынік — узважаная сума, дзе правал адной катэгорыі прыкметна зніжае вынік. Даныя: OpenStreetMap і Google." },
      { q: "Ці ўлічваецца смог?", a: "Так. Бягучы індэкс якасці паветра найбліжэйшай станцыі GIOŚ дае штраф да агульнага бала — для Кракава з яго зімовым смогам гэта асабліва важна. Штраф паказаны асобным радком, а не схаваны ў сярэднім." },
      { q: "У якіх гарадах працуе ацэнка?", a: "У Кракаве і Варшаве. Іншыя гарады Польшчы дадамо пазней — а бот Kwadrat PL ужо шукае жыллё ў 8 гарадах." },
      { q: "Наколькі дакладныя даныя?", a: "Карты абнаўляюцца з затрымкай: новая крама ці садок мог яшчэ не трапіць у даныя. Ацэнка — арыенцір для параўнання адрасоў паміж сабой, а не абсалютная ісціна." },
    ],
  },
  pl: {
    title: "Ocena lokalizacji w Krakowie — sprawdź adres za darmo",
    btn: "Oceń adres za darmo",
    desc: "Wpisz adres w Krakowie i zobacz wynik 0–100 za transport, sklepy, szkoły i tereny zielone. Najbliższe obiekty z odległościami. Za darmo i bez rejestracji.",
    h1: "Ocena lokalizacji w Krakowie",
    lead: "Wpisz adres albo stuknij punkt na mapie — pokażemy, jak wygodnie się tam mieszka: łączny wynik 0–100 i rozbicie na transport, infrastrukturę, szkoły i zieleń, z najbliższymi obiektami i odległościami.",
    cta: `Szukasz mieszkania lub pokoju w Krakowie? Bot pokaże świeże ogłoszenia z ${CLAIMS.pl.src} — z oceną ceny, filtrem anty-scam i powiadomieniami.`,
    faq: [
      { q: "Jak liczony jest wynik?", a: "Patrzymy na realne obiekty wokół adresu: przystanki tramwajowe, stacje kolejowe (SKA), autobusy, sklepy, apteki, szkoły, przedszkola i parki. W Krakowie nie ma metra, więc kręgosłupem transportu są tramwaje i kolej — bez nich trudno o wysoki wynik. Łączna ocena to suma ważona, w której słaba kategoria wyraźnie obniża rezultat. Dane: OpenStreetMap i Google." },
      { q: "Czy smog jest uwzględniany?", a: "Tak. Bieżący indeks jakości powietrza z najbliższej stacji GIOŚ obniża łączny wynik — w Krakowie, z jego zimowym smogiem, to szczególnie istotne. Kara pokazywana jest w osobnej linii, nie znika w średniej." },
      { q: "Jakie miasta są obsługiwane?", a: "Kraków i Warszawa. Kolejne miasta dodamy później — a bot Kwadrat PL już teraz szuka mieszkań w 8 miastach." },
      { q: "Jak dokładne są dane?", a: "Mapy aktualizują się z opóźnieniem: nowy sklep czy przedszkole mogły jeszcze nie trafić do danych. Wynik to punkt odniesienia do porównywania adresów, nie absolutna prawda." },
    ],
  },
  en: {
    title: "Kraków location score — check any address for free",
    btn: "Check an address for free",
    desc: "Enter a Kraków address and get a 0–100 score for transit, shops, schools and green areas. Nearest places with distances. Free, no sign-up.",
    h1: "Kraków location score",
    lead: "Enter an address or tap a point on the map — we'll show how liveable it is: an overall 0–100 score with a breakdown for transit, infrastructure, schools and greenery, plus the nearest places and distances.",
    cta: `Looking for a flat or room in Kraków? The bot shows fresh listings from ${CLAIMS.en.src} — with price insights, an anti-scam filter and alerts.`,
    faq: [
      { q: "How is the score calculated?", a: "We look at real places around the address: tram stops, railway stations (SKA), buses, shops, pharmacies, schools, kindergartens and parks. Kraków has no metro, so trams and trains form the transit backbone — without them a high score is out of reach. The total is a weighted sum where one weak category clearly drags the result down. Data: OpenStreetMap and Google." },
      { q: "Is smog taken into account?", a: "Yes. The current air quality index from the nearest GIOŚ station lowers the overall score — especially relevant in Kraków with its winter smog. The penalty is shown as a separate line, not hidden in the average." },
      { q: "Which cities are supported?", a: "Kraków and Warsaw. More Polish cities will follow — and the Kwadrat PL bot already searches homes in 8 cities." },
      { q: "How accurate is the data?", a: "Maps update with a delay: a new shop or kindergarten may not be in the data yet. The score is a benchmark for comparing addresses, not absolute truth." },
    ],
  },
};

// город → страница инструмента: тексты, slug, центр/зум карты, ссылка на пару
const TOOL_PAGES = {
  warszawa: { slug: TOOL_SLUG, texts: TOOL, center: [52.2318, 21.006], zoom: 11, other: "krakow" },
  krakow: { slug: TOOL_KRK_SLUG, texts: TOOL_KRK, center: [50.0619, 19.9369], zoom: 12, other: "warszawa" },
};

// строки UI инструмента — из словаря Mini App (не дублируем переводы)
function toolL10n(lang) {
  const keys = ["locInput", "locBtn", "locMapHint", "locPick", "locNotFound", "locLoad",
    "locLoad1", "locLoad2", "locLoad3", "locLoad4",
    "airT", "airL0", "airL1", "airL2", "airL3", "airL4", "airL5",
    "noiseT", "noiseRoad", "noiseRail",
    "locErr", "locBusy", "locRate", "locOnlyWaw", "locNearT",
    "verdictExcellent", "verdictGood", "verdictAverage", "verdictWeak",
    "catTransport", "catInfra", "catSchools", "catGreen",
    "kMetro", "kRail", "kTram", "kBus", "kGrocery", "kPharmacy", "kHealth", "kFood",
    "kServices", "kSport", "kVet", "kPlayground", "kMall", "kMarketplace",
    "kSchool", "kKindergarten", "kPark", "kForest", "kGreen"];
  const out = {};
  for (const k of keys) out[k] = KW.DICT[k][lang];
  return out;
}

const TOOL_CSS = `
.lt-bar{ display:flex; gap:10px; margin:18px 0 8px }
.lt-bar input{ flex:1; background:var(--card); border:1px solid var(--border); color:var(--text);
  border-radius:12px; padding:12px 14px; font-size:16px; outline:none; font-family:inherit }
.lt-bar input:focus{ border-color:var(--accent) }
.lt-bar .btn{ flex:0 0 auto }
.lt-cands{ display:flex; flex-direction:column; gap:6px; margin:0 0 10px }
.lt-cands button{ text-align:left; background:var(--card); border:1px solid var(--border);
  color:var(--text); border-radius:10px; padding:10px 12px; font-size:14px; cursor:pointer; font-family:inherit }
.lt-hint{ color:var(--muted); font-size:13px; margin:0 0 10px }
#lt-map{ height:320px; border-radius:16px; border:1px solid var(--border); margin:0 0 18px; z-index:0 }
.lt-state{ color:var(--muted); text-align:center; padding:18px 0 }
.load-icons{ font-size:26px; letter-spacing:8px }
.load-icons span{ display:inline-block; animation:hop 1.2s ease-in-out infinite }
.load-icons span:nth-child(2){ animation-delay:.15s }
.load-icons span:nth-child(3){ animation-delay:.3s }
.load-icons span:nth-child(4){ animation-delay:.45s }
@keyframes hop{ 0%,100%{ transform:translateY(0); opacity:.35 } 30%{ transform:translateY(-9px); opacity:1 } }
.load-phrase{ margin-top:10px; transition:opacity .25s }
.lt-card{ background:var(--card); border:1px solid var(--border); border-radius:16px;
  padding:18px; margin-bottom:18px }
.lt-head{ display:flex; align-items:center; gap:16px; margin-bottom:14px }
.lt-num{ font-size:46px; font-weight:800; line-height:1; min-width:80px; text-align:center }
.lt-num small{ display:block; font-size:11px; font-weight:400; color:var(--muted) }
.lt-verdict{ font-size:18px; font-weight:800 }
.lt-addr{ color:var(--muted); font-size:13.5px; margin-top:3px; line-height:1.4 }
.lt-v-excellent,.lt-v-good{ color:#1a8a56 } .lt-v-average{ color:#a8730b } .lt-v-weak{ color:#c33 }
.lt-cat{ margin-bottom:14px }
.lt-cat .t{ display:flex; justify-content:space-between; font-size:14px; margin-bottom:5px }
.lt-cat .t b{ font-variant-numeric:tabular-nums }
.lt-meter{ height:8px; background:var(--border); border-radius:99px; overflow:hidden }
.lt-meter i{ display:block; height:100% }
.lt-objs{ margin:6px 0 0; padding:0; list-style:none; font-size:12.5px; color:var(--muted); line-height:1.6 }
.lt-objs b{ color:var(--text); font-weight:600 }
.lt-legal{ color:var(--muted); font-size:12px; line-height:1.6; margin:14px 0 26px }
@media (prefers-color-scheme: dark){
  .lt-dark-tiles .leaflet-tile{ filter:invert(1) hue-rotate(180deg) brightness(.92) saturate(.7) }
  .lt-dark-tiles .leaflet-container{ background:#111 }
}
`;

function toolPage(meta, cityKey = "warszawa") {
  const lang = meta.code;
  const cfg = TOOL_PAGES[cityKey];
  const t = cfg.texts[lang];
  const suffix = cfg.slug;
  const other = TOOL_PAGES[cfg.other];
  const canonical = url(meta.path + suffix);
  const title = (t.title + " | " + SITE.name).length <= 60 ? `${t.title} | ${SITE.name}` : t.title;
  const L10N = toolL10n(lang);
  const faqHtml = t.faq.map((f, i) => `
    <details class="faq" id="faq-${i + 1}">
      <summary><span role="heading" aria-level="3">${esc(f.q)}</span></summary>
      <div class="faq-a">${esc(f.a)}</div>
    </details>`).join("");
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebApplication", "@id": canonical + "#app", name: t.h1, url: canonical,
        applicationCategory: "UtilitiesApplication", operatingSystem: "Any",
        offers: { "@type": "Offer", price: "0", priceCurrency: "PLN" },
        description: t.desc, inLanguage: meta.hreflang },
      { "@type": "FAQPage", "@id": canonical + "#faq", inLanguage: meta.hreflang,
        mainEntity: t.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      { "@type": "BreadcrumbList", "@id": canonical + "#breadcrumb", itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE.name, item: url(meta.path) },
        { "@type": "ListItem", position: 2, name: t.h1, item: canonical },
      ] },
    ],
  });
  const chromeMeta = { ...meta, _suffix: suffix };
  return chromeOpen(chromeMeta, { title, desc: t.desc, canonical, altHtml: altLinksAt(suffix), jsonLd }) +
    `<link rel="stylesheet" href="/assets/leaflet/leaflet.css">
<style>${TOOL_CSS}</style>
<div class="crumb"><a href="${url(meta.path)}">${esc(SITE.name)}</a> / <span>${esc(t.h1)}</span></div>
<h1 class="art-h1">${esc(t.h1)}</h1>
<p class="art-lead">${esc(t.lead)}</p>
<div class="lt-bar">
  <input type="text" id="lt-q" autocomplete="off" placeholder="${esc(L10N.locInput)}">
  <button class="btn" id="lt-go">${esc(L10N.locBtn)}</button>
</div>
<div class="lt-cands" id="lt-cands" hidden></div>
<p class="lt-hint">${esc(L10N.locMapHint)}</p>
<div id="lt-map"></div>
<div class="lt-state" id="lt-state" hidden></div>
<div id="lt-result" hidden>
  <div class="lt-card">
    <div class="lt-head">
      <div class="lt-num"><span id="lt-score">–</span><small>/ 100</small></div>
      <div><div class="lt-verdict" id="lt-verdict"></div><div class="lt-addr" id="lt-addr"></div><div class="lt-addr" id="lt-air" hidden></div><div class="lt-addr" id="lt-noise" hidden style="color:#a8730b"></div></div>
    </div>
    <div id="lt-cats"></div>
  </div>
</div>
<p class="lt-legal">${esc(KW.DICT.locData[lang])} ${esc(KW.DICT.locLegal[lang])}</p>
<p class="lt-hint">📍 <a href="${url(meta.path + other.slug)}" style="color:var(--link)">${esc(other.texts[lang].h1)}</a></p>
<div class="art-cta" style="margin:6px 0 30px">
  <p style="margin:0 0 12px; color:var(--muted)">${esc(t.cta)}</p>
  <a class="btn" href="${SITE.bot}" rel="noopener">${Icons.svg("send")} ${esc(C[lang].ctaPrimary)}</a>
</div>
<h2 class="sec-h">${esc(C[lang].faqTitle)}</h2>
<div class="faq-list">${faqHtml}</div>
<script src="/assets/leaflet/leaflet.js"></script>
<script>
(function () {
  "use strict";
  var API = "https://kwadratpl-46-224-220-94.sslip.io";
  var T = ${JSON.stringify(L10N)};
  var LANG = ${JSON.stringify(lang)};
  var CITY = ${JSON.stringify(cityKey)};
  var KINDL = { metro: "kMetro", rail: "kRail", tram: "kTram", bus: "kBus", grocery: "kGrocery",
    pharmacy: "kPharmacy", health: "kHealth", food: "kFood", services: "kServices", sport: "kSport",
    vet: "kVet", playground: "kPlayground", mall: "kMall", marketplace: "kMarketplace",
    school: "kSchool", kindergarten: "kKindergarten", park: "kPark", forest: "kForest", green: "kGreen" };
  var CATS = [["transport", "catTransport", "🚇"], ["infra", "catInfra", "🛒"],
    ["schools", "catSchools", "🏫"], ["green", "catGreen", "🌳"]];
  var TONE = { transport: "#3390ec", infra: "#e0a13a", schools: "#8e7bef", green: "#4caf72" };
  function $(s) { return document.querySelector(s); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  document.body.classList.add("lt-dark-tiles");
  var map = L.map("lt-map", { zoomControl: false }).setView(${JSON.stringify(cfg.center)}, ${cfg.zoom});
  L.control.zoom({ position: "bottomright" }).addTo(map);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    { maxZoom: 18, attribution: "&copy; OpenStreetMap" }).addTo(map);
  var marker = null, circle = null, pins = [];
  map.on("click", function (e) { score(e.latlng.lat, e.latlng.lng, null); });

  var LOAD_KEYS = ["locLoad1", "locLoad2", "locLoad3", "locLoad4"];
  var loadTimer = null;
  function setState(key) {
    var el = $("#lt-state");
    clearInterval(loadTimer);
    loadTimer = null;
    if (!key) { el.hidden = true; return; }
    if (key === "locLoad") {
      el.innerHTML = '<div class="load-icons"><span>🚇</span><span>🛒</span>' +
        '<span>🏫</span><span>🌳</span></div>' +
        '<div class="load-phrase" id="lt-phrase">' + esc(T[LOAD_KEYS[0]]) + "</div>";
      var idx = 0, ph = el.querySelector("#lt-phrase");
      loadTimer = setInterval(function () {
        idx = (idx + 1) % LOAD_KEYS.length;
        ph.style.opacity = 0;
        setTimeout(function () { ph.textContent = T[LOAD_KEYS[idx]]; ph.style.opacity = 1; }, 250);
      }, 1700);
    } else {
      el.textContent = T[key];
    }
    el.hidden = false;
    $("#lt-result").hidden = true;
  }
  function errKey(status, detail) {
    if (status === 400) return "locOnlyWaw";
    if (status === 429) return "locRate";
    if (status === 503 && detail === "daily_capacity") return "locBusy";
    return "locErr";
  }
  function jfetch(u) {
    return fetch(u).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; })
        .then(function (d) { throw { s: r.status, d: d && d.detail }; });
      return r.json();
    });
  }
  var busy = false;
  function lookup() {
    var q = $("#lt-q").value.trim();
    if (q.length < 2 || busy) return;
    busy = true;
    $("#lt-cands").hidden = true;
    setState("locLoad");
    jfetch(API + "/api/location/geocode?q=" + encodeURIComponent(q) + "&lang=" + LANG + "&city=" + CITY)
      .then(function (d) {
        busy = false;
        var res = d.results || [];
        if (!res.length) { setState("locNotFound"); return; }
        if (res.length === 1) { score(res[0].lat, res[0].lon, res[0].label); return; }
        setState(null);
        var box = $("#lt-cands");
        box.innerHTML = "";
        res.forEach(function (c) {
          var b = document.createElement("button");
          b.type = "button";
          b.textContent = c.label;
          b.onclick = function () { box.hidden = true; score(c.lat, c.lon, c.label); };
          box.appendChild(b);
        });
        box.hidden = false;
      })
      .catch(function (e) { busy = false; setState(errKey(e.s, e.d)); });
  }
  $("#lt-go").onclick = lookup;
  $("#lt-q").addEventListener("keydown", function (e) { if (e.key === "Enter") lookup(); });

  function score(lat, lon, label) {
    if (busy === "s") return;
    busy = "s";
    setState("locLoad");
    jfetch(API + "/api/location/score?lat=" + lat.toFixed(5) + "&lon=" + lon.toFixed(5) + "&lang=" + LANG)
      .then(function (d) { busy = false; render(d, label); })
      .catch(function (e) { busy = false; setState(errKey(e.s, e.d)); });
  }
  function render(d, label) {
    setState(null);
    if (marker) map.removeLayer(marker);
    if (circle) map.removeLayer(circle);
    pins.forEach(function (p) { map.removeLayer(p); });
    pins = [];
    marker = L.marker([d.lat, d.lon]).addTo(map);
    circle = L.circle([d.lat, d.lon], { radius: d.radius || 1200, weight: 1,
      color: "#3390ec", opacity: .5, fillOpacity: .05 }).addTo(map);
    CATS.forEach(function (c) {
      (d.categories[c[0]].objects || []).forEach(function (o) {
        if (o.lat == null) return;
        var p = L.circleMarker([o.lat, o.lon], { radius: 5, weight: 1, color: "#fff",
          fillColor: TONE[c[0]], fillOpacity: .95 })
          .bindTooltip((o.name ? esc(o.name) + " · " : "") + esc(T[KINDL[o.kind]] || o.kind) + " · " + o.dist + " m");
        p.addTo(map);
        pins.push(p);
      });
    });
    map.setView([d.lat, d.lon], 14);
    $("#lt-score").textContent = d.score;
    var v = $("#lt-verdict");
    v.textContent = T["verdict" + d.verdict.charAt(0).toUpperCase() + d.verdict.slice(1)];
    v.className = "lt-verdict lt-v-" + d.verdict;
    $("#lt-addr").textContent = label || d.label || (d.lat.toFixed(4) + ", " + d.lon.toFixed(4));
    var airEl = $("#lt-air");
    if (d.air) {
      airEl.textContent = "🌬 " + T.airT + ": " + T["airL" + d.air.level] +
        (d.air.penalty ? " · " + d.air.penalty : "") +
        " · GIOŚ, " + (d.air.dist / 1000).toFixed(1) + " km";
      airEl.style.color = d.air.level >= 4 ? "#c33" : d.air.level >= 2 ? "#a8730b" : "";
    }
    airEl.hidden = !d.air;
    var nEl = $("#lt-noise");
    if (d.noise) {
      var np = [];
      if (d.noise.road != null) np.push(T.noiseRoad.split("{n}").join(d.noise.road));
      if (d.noise.rail != null) np.push(T.noiseRail.split("{n}").join(d.noise.rail));
      nEl.textContent = "🔊 " + T.noiseT + ": " + np.join(", ");
    }
    nEl.hidden = !d.noise;
    $("#lt-cats").innerHTML = CATS.map(function (c) {
      var cat = d.categories[c[0]];
      var objs = (cat.objects || []).slice(0, 3).map(function (o) {
        var kind = esc(T[KINDL[o.kind]] || o.kind);
        return o.name
          ? "<li><b>" + esc(o.name) + "</b> · " + kind.toLowerCase() + " · " + o.dist + " m</li>"
          : "<li><b>" + kind + "</b> · " + o.dist + " m</li>";
      }).join("");
      return '<div class="lt-cat"><div class="t"><span>' + c[2] + " " + esc(T[c[1]]) +
        "</span><b>" + cat.score + "</b></div>" +
        '<div class="lt-meter"><i style="width:' + cat.score + '%; background:' + TONE[c[0]] + '"></i></div>' +
        (objs ? '<ul class="lt-objs">' + objs + "</ul>" : "") + "</div>";
    }).join("");
    $("#lt-result").hidden = false;
  }
  var p = new URLSearchParams(location.search);
  if (p.get("q")) { $("#lt-q").value = p.get("q"); lookup(); }
})();
</script>` +
    chromeClose(chromeMeta);
}

// AI-краулеры перечислены явно (сайт и так открыт '*' — это фиксирует намерение
// на будущее: если кто-то добавит точечный Disallow, эти строки не потеряются)
const AI_CRAWLERS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User",       // OpenAI
  "ClaudeBot", "Claude-User", "Claude-SearchBot",  // Anthropic
  "PerplexityBot", "Perplexity-User",              // Perplexity
  "Google-Extended", "Applebot-Extended",          // Gemini / Apple Intelligence
  "Bingbot",                                        // Bing Copilot
];
const robots = `User-agent: *
Allow: /

${AI_CRAWLERS.map((ua) => `User-agent: ${ua}\nAllow: /`).join("\n\n")}

Sitemap: ${url("sitemap.xml")}
`;

// ── llms.txt — единый источник данных с сайтом (гайды/города/FAQ не расходятся) ──
function llmsTxt() {
  const en = C.en;
  const guidesLines = GUIDES.map((g) => {
    const seo = g.seo.en;
    return `- [${seo.h1 || pick2(KW.DICT[g.dictKey], "en")}](${url("en/guides/" + g.slug + "/")}): ${seo.desc}`;
  }).join("\n");
  const citiesLines = SITE.cities.map((slug) => `- [${CITY[slug].en}](${url("en/cities/" + slug + "/")}): ${CITY_LEAD[slug].en}`).join("\n");
  const faqLines = en.faq.map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n\n");
  return `# ${SITE.name}

> ${en.desc}

## What it does
${en.features.map((f) => `- ${f.t}: ${f.d}`).join("\n")}

## Key facts
- Price: completely free, no sign-up, no app to install — runs inside Telegram.
- Cities covered: ${SITE.cities.map((s) => CITY[s].en).join(", ")}.
- Listing sources: ${CLAIMS.en.src} (public listings only).
- Listing types: long-term flats and rooms.
- Interface languages: Russian, Ukrainian, Belarusian, Polish, English.
- Update frequency: listings refreshed ${CLAIMS.en.fresh}; new matches are pushed to subscribers after each refresh.
- Not a real-estate agency; listings remain the property of their original source sites.

## Renter guides
${guidesLines}

## Cities
${citiesLines}

## FAQ
${faqLines}

## Free tools
- [${TOOL.en.h1}](${url("en/" + TOOL_SLUG)}): ${TOOL.en.desc}
- [${TOOL_KRK.en.h1}](${url("en/" + TOOL_KRK_SLUG)}): ${TOOL_KRK.en.desc}

## Links
- [Telegram bot @KwadratPLBot](${SITE.bot})
- Website: [English](${url("en/")}) · [Polski](${url("pl/")}) · [Українська](${url("ua/")}) · [Беларуская](${url("by/")}) · [Русский](${url("")})
- [Renter guides](${url("en/guides/")})
- [Cities](${url("en/cities/")})
- [Privacy policy](${url("en/privacy/")})
- [Support the project](${SITE.donate})

## Last updated
${BUILD_DATE}
`;
}

// ── запись ───────────────────────────────────────────────────────────────────
let count = 0;
for (const meta of LANGS) {
  const dir = meta.path ? join(OUT, meta.path) : OUT;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), page(meta));
  const privDir = join(dir, "privacy");
  mkdirSync(privDir, { recursive: true });
  writeFileSync(join(privDir, "index.html"), privacyPage(meta));
  count += 2;

  const guidesDir = join(dir, "guides");
  mkdirSync(guidesDir, { recursive: true });
  writeFileSync(join(guidesDir, "index.html"), guidesHubPage(meta));
  count += 1;
  for (const g of GUIDES) {
    const gDir = join(guidesDir, g.slug);
    mkdirSync(gDir, { recursive: true });
    writeFileSync(join(gDir, "index.html"), guidePage(meta, g));
    count += 1;
  }

  const citiesDir = join(dir, "cities");
  mkdirSync(citiesDir, { recursive: true });
  writeFileSync(join(citiesDir, "index.html"), citiesHubPage(meta));
  count += 1;
  for (const slug of SITE.cities) {
    const cDir = join(dir, "cities", slug);
    mkdirSync(cDir, { recursive: true });
    writeFileSync(join(cDir, "index.html"), cityPage(meta, slug));
    count += 1;
  }

  for (const cityKey of Object.keys(TOOL_PAGES)) {
    const toolDir = join(dir, TOOL_PAGES[cityKey].slug.replace(/\/$/, ""));
    mkdirSync(toolDir, { recursive: true });
    writeFileSync(join(toolDir, "index.html"), toolPage(meta, cityKey));
    count += 1;
  }
}
// Leaflet для инструмента — синк из webapp/vendor (single source, без CDN)
cpSync(join(__dirname, "..", "..", "webapp", "vendor", "leaflet"),
  join(OUT, "assets", "leaflet"), { recursive: true });
// код виджета — отдельными файлами: на главной он грузится по клику, а не
// висит ~900 словами JS в тексте страницы
mkdirSync(join(OUT, "widget-code"), { recursive: true });
for (const l of LANGS) writeFileSync(join(OUT, "widget-code", `kwadrat-widget-${l.code}.js`), widgetCodeFor(l.code));
writeFileSync(join(OUT, "404.html"), notFoundPage());
writeFileSync(join(OUT, "sitemap.xml"), sitemap());
writeFileSync(join(OUT, "robots.txt"), robots);
writeFileSync(join(OUT, "llms.txt"), llmsTxt());

console.log(`OK: ${count} страниц + sitemap.xml + robots.txt → ${OUT}`);
console.log("Языки:", LANGS.map((l) => l.hreflang).join(", "));
console.log("Города:", SITE.cities.map((k) => CITY[k].ru).join(", "));
