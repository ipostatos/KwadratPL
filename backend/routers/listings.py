# ===========================================================================
# POST /api/listings — приём свежего listings.json от внешнего фетчера
# (GitHub Actions / локальный ПК); авторизация: заголовок X-Ingest-Token.
# Пишет webapp/data/listings.json атомарно, диффит по seen-ids, матчит
# подписки, шлёт уведомления в Telegram.
# ===========================================================================
import asyncio
import hmac
import json
import os
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.responses import FileResponse

import bot as bot_module
import community as community_module
from config import COMMUNITY_CHAT_ID, COMMUNITY_LANG, INGEST_TOKEN, LISTINGS_PATH, in_quiet, log
from db import db
from matching import matches

router = APIRouter()

_ingest_lock = asyncio.Lock()          # два параллельных инжеста = двойные пуши
_bg_tasks: set = set()                 # держим ссылки: create_task хранит weakref


def _spawn(coro):
    t = asyncio.create_task(coro)
    _bg_tasks.add(t)
    t.add_done_callback(_bg_tasks.discard)
    return t


def _write_listings(payload: dict):
    # атомарная запись — Caddy никогда не отдаст недописанный файл
    LISTINGS_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = str(LISTINGS_PATH) + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, LISTINGS_PATH)


MERGE_TTL_S = 6 * 3600   # как MERGE_TTL_H в tools/fetch-olx.py


def _stamp(v):
    try:
        ts = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
        return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None


def _read_current():
    try:
        with open(LISTINGS_PATH, encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else None
    except (OSError, ValueError):
        return None


def _keep_newer_sources(payload: dict, current: dict | None, now=None) -> list[str]:
    """Кто собрал источник позже, того и строки. Фетчеров два (VPS: OLX+Morizon,
    GitHub: Otodom), каждый читает ленту в начале прогона и шлёт её целиком в
    конце. 02.12 23:34: VPS прочёл ленту, GitHub за это время прислал свежий
    Otodom, а VPS через минуту затёр его старыми строками из своего чтения.
    Поэтому под _ingest_lock по fetched_at сравниваем каждый источник с текущим
    файлом и более свежий берём оттуда: строки, штамп, части, здоровье.
    Payload без fetched_at (старый формат, ручной POST) не трогаем.
    Возвращает источники, взятые из текущего файла."""
    if not current:
        return []
    cur_f, pay_f = current.get("fetched_at"), payload.get("fetched_at")
    if not isinstance(cur_f, dict) or not isinstance(pay_f, dict):
        return []
    now = now or datetime.now(timezone.utc)
    taken = []
    for src, cur_v in cur_f.items():
        cur_at = _stamp(cur_v)
        if cur_at is None:
            continue
        pay_at = _stamp(pay_f.get(src))
        if pay_at is not None:
            if cur_at <= pay_at:
                continue
        elif (now - cur_at).total_seconds() >= MERGE_TTL_S:
            continue   # фетчер сам выкинул протухший источник — не воскрешаем
        taken.append(src)
    if not taken:
        return []
    names = set(taken)
    cur_rows = [l for l in current.get("listings") or []
                if isinstance(l, dict) and l.get("id")
                and str(l.get("source", "")).lower() in names]
    payload["listings"] = [l for l in payload["listings"]
                           if str(l.get("source", "")).lower() not in names] + cur_rows
    payload["count"] = len(payload["listings"])
    pay_f.update({src: cur_f[src] for src in taken})
    parts = payload.get("fetched_parts") if isinstance(payload.get("fetched_parts"), dict) else {}
    parts = {k: v for k, v in parts.items() if k.split("/", 1)[0] not in names}
    cur_parts = current.get("fetched_parts") if isinstance(current.get("fetched_parts"), dict) else {}
    parts.update({k: v for k, v in cur_parts.items() if k.split("/", 1)[0] in names})
    if parts:
        payload["fetched_parts"] = parts
    cur_health = current.get("sources") if isinstance(current.get("sources"), dict) else {}
    if isinstance(payload.get("sources"), dict):
        for src in taken:
            if isinstance(cur_health.get(src), dict):
                payload["sources"][src] = cur_health[src]
    return taken


def _record_source_health(sources, now: int) -> list[str]:
    """Пишет {source: {ok, errors}} последнего инжеста; → источники, по
    которым пора алертить (0 объявлений + ошибки, не алертили сегодня)."""
    if not isinstance(sources, dict):
        return []
    day = time.strftime("%Y-%m-%d", time.gmtime(now))
    down = []
    with db() as c:
        for name, st in sources.items():
            if not isinstance(st, dict):
                continue
            ok = int(st.get("ok") or 0)
            err = int(st.get("errors") or 0)
            prev = c.execute("SELECT last_ok_ts, alerted_day FROM source_health WHERE source=?",
                             (str(name),)).fetchone()
            last_ok = now if ok else (prev["last_ok_ts"] if prev else None)
            alerted = prev["alerted_day"] if prev else None
            if ok == 0 and err > 0 and alerted != day:
                down.append(str(name))
                alerted = day
            c.execute("""INSERT OR REPLACE INTO source_health
                         (source, ok, errors, ts, last_ok_ts, alerted_day)
                         VALUES(?,?,?,?,?,?)""", (str(name), ok, err, now, last_ok, alerted))
    return down


@router.get("/api/listings/export")
def export_listings(x_ingest_token: str = Header("")):
    """Текущая лента для частичного фетчера (Otodom на GitHub): он вливает в неё
    свои строки и шлёт обратно. Публичный /data/listings.json Caddy отдаёт только
    с нашим Referer (анти-скрейп), поэтому отдельный вход по ingest-токену."""
    if not hmac.compare_digest(x_ingest_token, INGEST_TOKEN):
        raise HTTPException(401, "bad ingest token")
    if not LISTINGS_PATH.exists():
        raise HTTPException(404, "no listings yet")
    return FileResponse(LISTINGS_PATH, media_type="application/json",
                        headers={"Cache-Control": "no-store"})


@router.post("/api/listings")
async def ingest(request: Request, x_ingest_token: str = Header("")):
    if not hmac.compare_digest(x_ingest_token, INGEST_TOKEN):
        raise HTTPException(401, "bad ingest token")
    # Caddy режет тело на 10MB; страховка на случай прямого доступа к порту
    try:
        if int(request.headers.get("content-length") or 0) > 15 * 1024 * 1024:
            raise HTTPException(413, "payload too large")
    except ValueError:
        raise HTTPException(411, "content-length required")
    payload = await request.json()
    listings = payload.get("listings") if isinstance(payload, dict) else None
    if not listings or not isinstance(listings, list):
        raise HTTPException(422, "empty listings")
    # мусорные элементы отбрасываем сразу, а не роняем инжест 500-кой на полпути
    listings = [l for l in listings if isinstance(l, dict) and l.get("id")]
    if not listings:
        raise HTTPException(422, "empty listings")
    payload["listings"] = listings

    def _price(l):
        try:
            return int(l.get("price") or 0)
        except (TypeError, ValueError):
            return 0

    async with _ingest_lock:
        now = int(time.time())
        # 0) гонка двух фетчеров: более свежий источник из текущего файла
        taken = _keep_newer_sources(payload, await asyncio.to_thread(_read_current))
        if taken:
            listings = payload["listings"]
            log.info("ingest: kept newer %s from current feed (concurrent fetchers)",
                     ",".join(sorted(taken)))
        # 1) читаем прошлые снимки (id → последняя цена) ДО записи файла
        with db() as c:
            first_run = c.execute("SELECT COUNT(*) FROM seen").fetchone()[0] == 0
            stored, first_seen = {}, {}
            for r in c.execute("SELECT id, price, first_ts FROM seen"):
                stored[r["id"]] = r["price"]
                first_seen[r["id"]] = r["first_ts"]
        seen = set(stored.keys())
        # источники, которые мы уже знаем (префикс id: olx-/otodom-/morizon-).
        # Источник, вернувшийся после долгого простоя (seen вычищен за 60 дней),
        # = бутстрап ДЛЯ НЕГО: иначе все его живые лоты ушли бы пушами как «новые»
        def _src_of(lid):
            return lid.split("-", 1)[0] if "-" in lid else ""
        known_src = {_src_of(i) for i in seen}
        now_ms = now * 1000
        for l in listings:
            lid = str(l["id"])
            # нет честной даты публикации → дата первого появления у нас
            if l.get("tsApprox"):
                l["ts"] = (first_seen.get(lid) or now) * 1000
            # дата из будущего (часовой пояс источника) → не позже «сейчас»
            if isinstance(l.get("ts"), (int, float)) and l["ts"] > now_ms:
                l["ts"] = now_ms

        # 2) история цен на своей стороне: если цена упала vs наш снимок и у
        #    объявления ещё нет oldPrice — проставляем (работает для всех
        #    источников, не только OLX previous_value)
        drops = 0
        for l in listings:
            if not (isinstance(l, dict) and l.get("id")):
                continue
            cur = _price(l)
            prev = stored.get(str(l["id"]))
            if prev and cur and cur < prev and not l.get("oldPrice"):
                l["oldPrice"] = prev
                drops += 1

        # 2b) геоданные из geo_listings (фоновый geo_enrich): координаты,
        #     точность и предрасчитанная оценка локации попадают в публичный
        #     listings.json только здесь — файл вне инжеста не переписывается
        with db() as c:
            geo_rows = {r["id"]: r for r in c.execute(
                "SELECT id, lat, lon, precision, score, cats FROM geo_listings "
                "WHERE lat IS NOT NULL")}
        for l in listings:
            g = geo_rows.get(str(l.get("id") or ""))
            if not g:
                continue
            if not isinstance(l.get("lat"), (int, float)):
                l["lat"], l["lon"] = g["lat"], g["lon"]
            l["geoPrec"] = l.get("geoPrec") or g["precision"]
            if g["score"] is not None:
                l["locScore"] = g["score"]
            if g["cats"]:
                try:
                    l["locCats"] = json.loads(g["cats"])   # [transport,infra,schools,green]
                except ValueError:
                    pass

        # 3) запись файла (уже с проставленным oldPrice) — в тред
        await asyncio.to_thread(_write_listings, payload)

        # 3b) здоровье источников: фетчер «зелёный», даже если источник отдал
        #     ноль (так OLX молча пролежал 403 две недели). Источник с 0
        #     объявлений и ошибками → алерт админу раз в сутки
        down = _record_source_health(payload.get("sources"), now)
        if down:
            _spawn(bot_module.alert_admins(
                "⚠️ KwadratPL: источник(и) не отдают объявления: " + ", ".join(down)
                + ". Фетчер при этом зелёный — проверь лог kwadratpl-fetcher."))

        # 4) upsert ts+price у ВСЕХ живых объявлений (иначе лот старше 60 дней
        #    вычищался бы и снова становился «новым»)
        ids = [(str(l["id"]), now, _price(l) or None, now) for l in listings]
        fresh = [l for l in listings if str(l["id"]) not in seen]
        # пушим только действительно свежее: лот своего источника, который мы
        # уже знаем, и опубликованный не раньше 48 ч назад (если дата честная)
        def _alertable(l):
            if _src_of(str(l["id"])) not in known_src:
                return False
            ts = l.get("ts")
            if not isinstance(ts, (int, float)) or ts <= 0:
                return True
            ts_ms = ts if ts > 1e12 else ts * 1000   # фетчер шлёт мс, старые данные — сек
            return now_ms - ts_ms < 48 * 3600 * 1000
        alert = [l for l in fresh if _alertable(l)]
        with db() as c:
            c.executemany("""INSERT INTO seen(id, ts, price, first_ts) VALUES(?,?,?,?)
                             ON CONFLICT(id) DO UPDATE SET
                               ts=excluded.ts, price=excluded.price""", ids)
            c.execute("DELETE FROM seen WHERE ts < ?", (now - 60 * 86400,))
            rows = c.execute("""
                SELECT s.user_id, s.data, u.lang, u.quiet_from, u.quiet_to FROM subs s
                JOIN users u ON u.id = s.user_id
                WHERE s.notify = 1 AND COALESCE(u.muted, 0) = 0
            """).fetchall()
        if drops:
            log.info("ingest: %d price drops detected from own snapshots", drops)

    notified = 0
    if not first_run and alert and rows:
        # uid -> {lang, quiet, hits: {listing_id: (listing, matched_sub)}}
        per_user: dict[int, dict] = {}
        for r in rows:
            # битая подписка (старые строки до валидации) не должна ронять
            # весь пайплайн уведомлений
            try:
                sub = json.loads(r["data"])
                quiet = in_quiet(r["quiet_from"], r["quiet_to"])
                u = per_user.setdefault(
                    r["user_id"], {"lang": r["lang"], "quiet": quiet, "hits": {}})
                for l in alert:
                    if matches(l, sub):
                        # один лот может подойти под две подписки — дедуп по id,
                        # для explainability запоминаем первую совпавшую подписку
                        u["hits"].setdefault(str(l["id"]), (l, sub))
            except Exception as e:
                log.warning("bad sub for user %s skipped: %s", r["user_id"], e)
        buffered = []
        for uid, u in per_user.items():
            pairs = list(u["hits"].values())   # [(listing, matched_sub), ...]
            if not pairs:
                continue   # подписка есть, совпадений нет — «notified» не считаем
            if u["quiet"]:
                # тихие часы: копим в буфер, утром уйдёт одной сводкой
                buffered.extend((uid, l["id"], now) for l, _s in pairs)
            else:
                # атрибут модуля (не прямой импорт имени) — чтобы monkeypatch на
                # bot.notify_user в тестах реально перехватывал вызов
                _spawn(bot_module.notify_user(uid, u["lang"] or "ru", pairs))
                notified += 1
        if buffered:
            with db() as c:
                c.executemany(
                    "INSERT OR IGNORE INTO pending(user_id, listing_id, ts) VALUES(?,?,?)",
                    buffered)

    posted = 0
    if not first_run and alert and COMMUNITY_CHAT_ID:
        # паблик-чат-фид находок — независим от подписок (rows), поэтому
        # не внутри "if ... and rows" выше; выключен по умолчанию (см. config.py)
        with db() as c:
            already = {r["listing_id"] for r in
                       c.execute("SELECT listing_id FROM community_posts")}
            c.execute("DELETE FROM community_posts WHERE ts < ?", (now - 60 * 86400,))
        market = community_module.build_market(listings)
        deals = community_module.pick_deals(alert, market, already)[:10]
        if deals:
            with db() as c:
                c.executemany(
                    "INSERT OR IGNORE INTO community_posts(listing_id, ts) VALUES(?,?)",
                    [(str(l["id"]), now) for l, _pct in deals])
            _spawn(bot_module.notify_community(COMMUNITY_CHAT_ID, COMMUNITY_LANG, deals))
            posted = len(deals)

    log.info("ingest: %d listings, %d fresh, %d users notified, %d community posts%s",
             len(listings), len(fresh), notified, posted, " (bootstrap)" if first_run else "")
    return {"accepted": len(listings), "fresh": len(fresh), "notified_users": notified,
            "community_posts": posted}
