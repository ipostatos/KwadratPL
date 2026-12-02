# ===========================================================================
# Telegram-бот: Bot/Dispatcher, команды /start /off /on /stats /widget,
# отправка уведомлений (notify_user) и утренняя сводка после тихих часов
# (digest_loop). Поллинг запускает app.py (lifespan) — здесь только Bot/Dispatcher.
# ===========================================================================
import asyncio
import html
import time
import urllib.parse

from aiogram import Bot, Dispatcher, F
from aiogram.exceptions import TelegramForbiddenError, TelegramRetryAfter
from aiogram.filters import Command, CommandStart
from aiogram.types import (InlineKeyboardButton, InlineKeyboardMarkup,
                           LabeledPrice, LinkPreviewOptions, Message,
                           PreCheckoutQuery, WebAppInfo)

from ai_usage import _ai_stats
from config import ADMIN_IDS, BOT_TOKEN, MAX_NOTIFY_PER_USER, WEBAPP_URL, in_quiet, log
from db import db
from texts import T, fmt_listing, lang_of, safe_listing_url
from widget_tokens import _issue_widget_token

bot = Bot(BOT_TOKEN)
dp = Dispatcher()


@dp.message(CommandStart())
async def on_start(m: Message):
    lang = lang_of(m.from_user.language_code if m.from_user else None)
    with db() as c:
        c.execute("INSERT OR IGNORE INTO users(id, lang, first_seen) VALUES(?,?,?)",
                  (m.chat.id, lang, int(time.time())))
        c.execute("UPDATE users SET lang=? WHERE id=?", (lang, m.chat.id))
    # deep-link /start donate — кнопка «Поддержать звёздами» из about.html
    if (m.text or "").split(maxsplit=1)[1:] == ["donate"]:
        await _send_donate_menu(m.chat.id, lang)
        return
    kb = InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text=T["start_btn"][lang], web_app=WebAppInfo(url=WEBAPP_URL))
    ]])
    await m.answer(T["start"][lang], reply_markup=kb)


# ── донаты Telegram Stars (XTR): меню сумм → инвойс → pre_checkout → спасибо ──
_STAR_AMOUNTS = (25, 100, 500)


async def _send_donate_menu(chat_id: int, lang: str):
    kb = InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text=f"⭐ {n}", callback_data=f"don:{n}")
        for n in _STAR_AMOUNTS]])
    await bot.send_message(chat_id, T["donate_pick"][lang], reply_markup=kb)


@dp.message(Command("donate"))
async def on_donate(m: Message):
    lang = lang_of(m.from_user.language_code if m.from_user else None)
    await _send_donate_menu(m.chat.id, lang)


@dp.callback_query(F.data.startswith("don:"))
async def on_donate_pick(q):
    try:
        amount = int(q.data.split(":", 1)[1])
    except ValueError:
        amount = 0
    if amount not in _STAR_AMOUNTS:
        await q.answer()
        return
    lang = lang_of(q.from_user.language_code if q.from_user else None)
    # Stars: currency XTR, provider_token пустой (нативная валюта Telegram)
    await bot.send_invoice(
        q.message.chat.id,
        title=T["donate_title"][lang],
        description=T["donate_desc"][lang],
        payload=f"donate-{amount}",
        currency="XTR",
        prices=[LabeledPrice(label=f"⭐ {amount}", amount=amount)],
    )
    await q.answer()


@dp.pre_checkout_query()
async def on_pre_checkout(q: PreCheckoutQuery):
    await q.answer(ok=True)


@dp.message(F.successful_payment)
async def on_paid(m: Message):
    lang = lang_of(m.from_user.language_code if m.from_user else None)
    log.info("donation: %s stars from %s", m.successful_payment.total_amount, m.chat.id)
    await m.answer(T["donate_thanks"][lang])


def _set_muted(chat_id: int, muted: int) -> str:
    with db() as c:
        c.execute("INSERT OR IGNORE INTO users(id, lang, first_seen) VALUES(?,?,?)",
                  (chat_id, "ru", int(time.time())))
        c.execute("UPDATE users SET muted=? WHERE id=?", (muted, chat_id))
        row = c.execute("SELECT lang FROM users WHERE id=?", (chat_id,)).fetchone()
    return (row["lang"] if row else None) or "ru"


@dp.message(Command("off"))
async def on_off(m: Message):
    lang = _set_muted(m.chat.id, 1)
    await m.answer(T["muted"][lang])


@dp.message(Command("on"))
async def on_on(m: Message):
    lang = _set_muted(m.chat.id, 0)
    await m.answer(T["unmuted"][lang])


@dp.message(Command("stats"))
async def on_stats(m: Message):
    uid = m.from_user.id if m.from_user else 0
    if uid not in ADMIN_IDS:
        # не палим статистику, но помогаем узнать свой id для настройки
        await m.answer(f"Ваш Telegram id: {uid}\nДобавьте его в ADMIN_IDS, чтобы включить /stats.")
        return
    s = _ai_stats()
    tt = s["today"]; tot = s["total"]
    lines = [
        f"🤖 Модель: {s['model']}",
        f"💵 Цена: ${s['pricing_usd_per_mtok']['input']}/1M вход · "
        f"${s['pricing_usd_per_mtok']['output']}/1M выход",
        "",
        f"Сегодня: {tt['calls']} разб. · {tt['input_tokens'] + tt['output_tokens']} ток · ${tt['cost_usd']}",
        f"Всего: {tot['calls']} разб. · {tot['input_tokens']} in / {tot['output_tokens']} out · ${tot['cost_usd']}",
        f"Лимит: {s['daily_limit_per_user']} разборов/юзер в сутки",
    ]
    if "budget_usd" in s:
        lines += ["", f"💰 Бюджет ${s['budget_usd']} · потрачено ${s['spent_usd']} · "
                      f"осталось ≈ ${s['remaining_usd']}"]
    lines += ["", "Точный баланс: console.anthropic.com → Billing"]
    await m.answer("\n".join(lines))


@dp.message(Command("widget"))
async def on_widget(m: Message):
    uid = m.from_user.id if m.from_user else 0
    lang = lang_of(m.from_user.language_code if m.from_user else None)
    if m.chat.type != "private":
        # токен — секрет; в группе его увидели бы все участники
        await m.answer("📱 /widget — только в личном чате с ботом.")
        return
    tok = _issue_widget_token(uid, lang)
    txt = (
        "📱 <b>Виджет KWADRAT для iPhone</b>\n\n"
        "Через бесплатное приложение <b>Scriptable</b> — без App Store и аккаунта разработчика:\n\n"
        "1. Установите <b>Scriptable</b> из App Store.\n"
        "2. Создайте новый скрипт и вставьте код виджета с сайта kwadratpl.pl (блок про виджет для iPhone).\n"
        "3. Нажмите ▶ — скрипт попросит токен. Вставьте этот:\n"
        f"<code>{html.escape(tok)}</code>\n"
        "Токен сохранится в Связке ключей iPhone, а не в тексте скрипта.\n"
        "4. Домашний экран → добавить виджет <b>Scriptable</b> → выберите скрипт.\n\n"
        "Токен только ваш — никому не показывайте. Новый /widget отзывает старый."
    )
    await m.answer(txt, parse_mode="HTML",
                   link_preview_options=LinkPreviewOptions(is_disabled=True))


def _search_url(sub: dict) -> str:
    """Диплинк в Mini App на поиск с фильтрами подписки — search.html читает
    эти параметры из query (см. webapp/search.html). Не все поля подписки
    туда пробрасываются (district/price/rooms search.html из URL не читает),
    но город+тип+условия — уже сильно точнее, чем просто открыть главную."""
    params = {"city": sub.get("city"), "type": sub.get("type")}
    if sub.get("owner") in ("private", "agency"):
        params["owner"] = sub["owner"]
    for k in ("pets", "parking", "balcony"):
        if sub.get(k):
            params[k] = "1"
    return WEBAPP_URL.rstrip("/") + "/search.html?" + urllib.parse.urlencode(params)


# ── explain-строка в пуше: рынок из listings.json, кэш 10 минут ────────────
# ts=None — «ещё не строили»: сравнение с 0.0 ломалось на свежезагруженной
# машине (monotonic < 600 сек аптайма → кэш казался валидным; поймано CI)
_market_cache = {"ts": None, "market": {}, "byid": {}}


def _push_market() -> dict:
    import json as _json

    import community
    from config import LISTINGS_PATH
    now = time.monotonic()
    if _market_cache["ts"] is None or now - _market_cache["ts"] > 600:
        try:
            with open(LISTINGS_PATH, encoding="utf-8") as f:
                listings = _json.load(f).get("listings") or []
            _market_cache["market"] = community.build_market(listings)
            _market_cache["byid"] = {str(x["id"]): x for x in listings
                                     if isinstance(x, dict) and x.get("id")}
        except Exception as e:
            log.warning("push market build failed: %s", e)
            _market_cache["market"] = {}
            _market_cache["byid"] = {}
        _market_cache["ts"] = now
    return _market_cache["market"]


async def alert_admins(text: str):
    """Служебный алерт владельцу (ADMIN_IDS из .env). Без ADMIN_IDS — только лог."""
    if not ADMIN_IDS:
        log.warning("admin alert (ADMIN_IDS empty): %s", text)
        return
    for aid in ADMIN_IDS:
        try:
            await bot.send_message(aid, text)
        except Exception as e:
            log.warning("admin alert to %s failed: %s", aid, e)


def server_listing(lid: str) -> dict | None:
    """Объявление из НАШЕГО listings.json (тот же 10-минутный кэш). AI-разбор
    и шеринг работают только с серверной копией: клиент присылает лишь id —
    иначе можно было закэшировать под чужим id подложный текст и вердикт."""
    _push_market()
    return _market_cache["byid"].get(str(lid))


def push_explain_line(l: dict, lang: str) -> str:
    """«✅ ниже рынка на 18% · 📍 84/100 · ⚠️ агентство» — сигналы карточки-
    объяснения Mini App, сжатые в одну строку пуша. Пусто = сигналов нет."""
    import community
    parts = []
    market = _push_market()
    v = community._ppm(l)
    if v is not None and market:
        base = f"{l.get('city')}|{l.get('type')}"
        med = market.get(f"{base}|{l['district']}") if l.get("district") else None
        if med is None:
            med = market.get(base)
        if med:
            pct = round((v - med) / med * 100)
            if pct <= -12:
                parts.append("✅ " + T["px_below"][lang].format(n=abs(pct)))
            elif pct >= 15:
                parts.append("⚠️ " + T["px_above"][lang].format(n=pct))
    if isinstance(l.get("locScore"), (int, float)):
        mark = "✅" if l["locScore"] >= 75 else ("⚠️" if l["locScore"] <= 40 else "📍")
        parts.append(f"{mark} " + T["px_loc"][lang].format(n=int(l["locScore"])))
    if l.get("agency") is True:
        parts.append("⚠️ " + T["px_agency"][lang])
    elif l.get("agency") is False:
        parts.append("✅ " + T["px_private"][lang])
    return " · ".join(parts)


def _listing_kb(l: dict, lang: str) -> InlineKeyboardMarkup | None:
    """Клавиатура пуша (ТОЛЬКО личка — web_app-кнопки в группах невалидны):
    источник + шторка Mini App (там AI-разбор, избранное, карточка-объяснение)
    + оценка локации, если у объявления есть координаты."""
    rows = []
    url = safe_listing_url(l.get("url"))
    if url:
        rows.append([InlineKeyboardButton(text=T["open"][lang], url=url)])
    lid = str(l.get("id") or "")
    if lid:
        base = WEBAPP_URL.rstrip("/")
        app_row = [InlineKeyboardButton(
            text=T["in_app"][lang],
            web_app=WebAppInfo(url=base + "/search.html?" + urllib.parse.urlencode(
                {"city": l.get("city") or "", "type": l.get("type") or "long",
                 "open": lid})))]
        if isinstance(l.get("lat"), (int, float)) and isinstance(l.get("lon"), (int, float)):
            app_row.append(InlineKeyboardButton(
                text=T["loc_btn"][lang],
                web_app=WebAppInfo(url=base + "/lokacja.html?" + urllib.parse.urlencode(
                    {"lat": l["lat"], "lon": l["lon"],
                     "prec": l.get("geoPrec") or ""}))))
        # серверное избранное: toggle прямо из пуша (лимит callback_data 64 байта)
        if len(lid.encode()) <= 60:
            app_row.append(InlineKeyboardButton(text="❤️", callback_data=f"fav:{lid}"))
        rows.append(app_row)
    return InlineKeyboardMarkup(inline_keyboard=rows) if rows else None


@dp.callback_query(F.data.startswith("fav:"))
async def on_fav_toggle(q):
    lid = q.data[4:]
    lang = lang_of(q.from_user.language_code if q.from_user else None)
    with db() as c:
        row = c.execute("SELECT 1 FROM favs WHERE user_id=? AND listing_id=?",
                        (q.from_user.id, lid)).fetchone()
        if row:
            c.execute("DELETE FROM favs WHERE user_id=? AND listing_id=?",
                      (q.from_user.id, lid))
        else:
            n = c.execute("SELECT COUNT(*) FROM favs WHERE user_id=?",
                          (q.from_user.id,)).fetchone()[0]
            if n >= 300:   # тот же потолок, что у PUT /api/favs
                await q.answer("⚠️ 300+")
                return
            c.execute("INSERT OR IGNORE INTO favs(user_id, listing_id, ts) VALUES(?,?,?)",
                      (q.from_user.id, lid, int(time.time())))
    await q.answer(T["fav_removed" if row else "fav_added"][lang])


async def notify_user(user_id: int, lang: str, hits: list):
    # hits: список пар (объявление, подписка-которая-совпала) для explainability;
    # допускаем и «голое» объявление (digest шлёт без подписки).
    # Есть фото — шлём sendPhoto (фото + «таблица» в подписи), иначе текстом.
    for item in hits[:MAX_NOTIFY_PER_USER]:
        l, sub = item if isinstance(item, tuple) else (item, None)
        kb = _listing_kb(l, lang)
        text = fmt_listing(l, lang, sub)
        # «почему подходит / что проверить» одной строкой (может быть пустой)
        try:
            ex = push_explain_line(l, lang)
            if ex:
                text += "\n" + ex
        except Exception as e:
            log.warning("push explain failed: %s", e)
        ph = l.get("photo")
        photo = ph if isinstance(ph, str) and ph.startswith("https://") else None
        # терминально только «пользователь заблокировал бота»; флуд-контроль —
        # подождать и повторить; не смогли отправить фото — фолбэк на текст
        for attempt in (1, 2):
            try:
                if photo:
                    await bot.send_photo(user_id, photo=photo, caption=text,
                                         parse_mode="HTML", reply_markup=kb)
                else:
                    await bot.send_message(
                        user_id, text, parse_mode="HTML", reply_markup=kb,
                        link_preview_options=LinkPreviewOptions(is_disabled=True))
                await asyncio.sleep(0.05)
                break
            except TelegramRetryAfter as e:
                if attempt == 2:
                    log.warning("notify %s: flood limit, giving up", user_id)
                    return
                await asyncio.sleep(e.retry_after + 0.5)
            except TelegramForbiddenError:
                log.info("notify %s: bot blocked", user_id)
                return
            except Exception as e:
                if photo:                      # Telegram не смог загрузить фото → текстом
                    log.info("notify %s: photo failed, fallback to text: %s", user_id, e)
                    photo = None
                    continue
                log.warning("notify %s failed on %s: %s", user_id, l.get("id"), e)
                break  # к следующему объявлению
    if len(hits) > MAX_NOTIFY_PER_USER:
        try:
            overflow = hits[MAX_NOTIFY_PER_USER:]
            _, extra_sub = overflow[0] if isinstance(overflow[0], tuple) else (overflow[0], None)
            url = _search_url(extra_sub) if extra_sub else WEBAPP_URL
            kb = InlineKeyboardMarkup(inline_keyboard=[[
                InlineKeyboardButton(text=T["start_btn"][lang], web_app=WebAppInfo(url=url))]])
            await bot.send_message(
                user_id, T["more"][lang].format(n=len(hits) - MAX_NOTIFY_PER_USER),
                reply_markup=kb)
        except Exception:
            pass


async def notify_community(chat_id: int, lang: str, deals: list):
    # deals: [(объявление, deal_pct), ...] — паблик-фид находок (community.py).
    # Публикуем в общий чат не спеша (0.3с между постами) — это витрина,
    # не персональный алерт, спешить некуда, и группу легко забанить за флуд.
    for l, pct in deals:
        url = safe_listing_url(l.get("url"))
        kb = None
        if url:
            kb = InlineKeyboardMarkup(inline_keyboard=[[
                InlineKeyboardButton(text=T["open"][lang], url=url)]])
        text = fmt_listing(l, lang, deal_pct=pct)
        ph = l.get("photo")
        photo = ph if isinstance(ph, str) and ph.startswith("https://") else None
        try:
            if photo:
                await bot.send_photo(chat_id, photo=photo, caption=text,
                                     parse_mode="HTML", reply_markup=kb)
            else:
                await bot.send_message(
                    chat_id, text, parse_mode="HTML", reply_markup=kb,
                    link_preview_options=LinkPreviewOptions(is_disabled=True))
            await asyncio.sleep(0.3)
        except TelegramForbiddenError:
            log.warning("community post: bot kicked from chat %s", chat_id)
            return
        except TelegramRetryAfter as e:
            await asyncio.sleep(e.retry_after + 0.5)
        except Exception as e:
            if photo:
                log.info("community post %s: photo failed, fallback to text: %s", l.get("id"), e)
                try:
                    await bot.send_message(
                        chat_id, text, parse_mode="HTML", reply_markup=kb,
                        link_preview_options=LinkPreviewOptions(is_disabled=True))
                except Exception as e2:
                    log.warning("community post %s failed: %s", l.get("id"), e2)
            else:
                log.warning("community post %s failed: %s", l.get("id"), e)


async def digest_loop():
    """Раз в 5 минут: пользователям, у которых тихое окно закончилось и есть
    накопленный буфер, шлём одну утреннюю сводку и чистим буфер."""
    while True:
        try:
            with db() as c:
                rows = c.execute("""
                    SELECT p.user_id, COUNT(*) AS n, u.lang, u.quiet_from, u.quiet_to
                    FROM pending p JOIN users u ON u.id = p.user_id
                    GROUP BY p.user_id
                """).fetchall()
                done = []
                for r in rows:
                    if in_quiet(r["quiet_from"], r["quiet_to"]):
                        continue  # окно ещё идёт
                    lang = r["lang"] or "ru"
                    kb = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(
                        text=T["start_btn"][lang], web_app=WebAppInfo(url=WEBAPP_URL))]])
                    try:
                        await bot.send_message(
                            r["user_id"], T["digest"][lang].format(n=r["n"]),
                            reply_markup=kb)
                        done.append((r["user_id"],))
                    except TelegramForbiddenError:
                        done.append((r["user_id"],))  # заблокировал — буфер не нужен
                    except Exception as e:
                        # транзиентный сбой: буфер оставляем, попробуем через 5 мин
                        log.warning("digest %s failed, keeping pending: %s",
                                    r["user_id"], e)
                if done:
                    c.executemany("DELETE FROM pending WHERE user_id=?", done)
                # страховка: буфер старше 3 дней никому не нужен
                c.execute("DELETE FROM pending WHERE ts < ?",
                          (int(time.time()) - 3 * 86400,))
        except Exception:
            log.exception("digest loop error")
        await asyncio.sleep(300)
