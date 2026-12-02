# ===========================================================================
# Конфигурация из env + мелкие временные утилиты (TZ, тихие часы).
# Единственное место, где читаются переменные окружения — импортируется
# всеми остальными модулями бэкенда.
# ===========================================================================
import logging
import os
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

log = logging.getLogger("kwadratpl")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

BASE = Path(__file__).resolve().parent
BOT_TOKEN = os.environ["BOT_TOKEN"]
INGEST_TOKEN = os.environ["INGEST_TOKEN"]
WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://kwadratpl-46-224-220-94.sslip.io")
WIDGET_STATE_URL = WEBAPP_URL.rstrip("/") + "/api/widget/state"
# AI-разбор объявления: включается автоматически при наличии ключа Anthropic.
# Модель настраивается (по умолчанию Haiku — дёшево для перевода/скам-скоринга).
def _ai_sdk_ok() -> bool:
    """SDK anthropic умеет messages.create(output_config=...) (>=0.77).
    Старый SDK падает TypeError на КАЖДОМ вызове: тогда AI выключаем целиком
    (кнопка в Mini App скрыта через /api/health), а не отдаём 502 на клик."""
    try:
        import inspect
        from anthropic.resources.messages import AsyncMessages
        return "output_config" in inspect.signature(AsyncMessages.create).parameters
    except Exception:
        return False


AI_ENABLED = bool(os.environ.get("ANTHROPIC_API_KEY")) and _ai_sdk_ok()
if os.environ.get("ANTHROPIC_API_KEY") and not AI_ENABLED:
    log.error(
        "AI выключен: пакет anthropic отсутствует или старше 0.77 (нет output_config). "
        "Обновите venv: pip install -r backend/requirements.txt")
ANALYZE_MODEL = os.environ.get("ANALYZE_MODEL", "claude-haiku-4-5")
AI_DAILY_LIMIT = int(os.environ.get("AI_DAILY_LIMIT", "40"))  # на пользователя, чтобы не жечь бюджет
# цена модели за 1M токенов (дефолт — Claude Haiku 4.5: $1 вход / $5 выход)
ANALYZE_PRICE_IN = float(os.environ.get("ANALYZE_PRICE_IN", "1.0"))
ANALYZE_PRICE_OUT = float(os.environ.get("ANALYZE_PRICE_OUT", "5.0"))
# сколько пополнено кредитов ($). Точного остатка у Anthropic нет в API — считаем
# «остаток ≈ бюджет − потрачено». 0 = не задан, тогда остаток не показываем.
# глобальный суточный потолок вызовов AI на всех пользователей (защита бюджета
# от фермы аккаунтов: per-user лимит его не ограничивает)
AI_GLOBAL_DAILY_LIMIT = int(os.environ.get("AI_GLOBAL_DAILY_LIMIT", "300"))
AI_BUDGET_USD = float(os.environ.get("AI_BUDGET_USD", "0"))
# кому доступна команда /stats (Telegram id через запятую)
ADMIN_IDS = {int(x) for x in os.environ.get("ADMIN_IDS", "").replace(" ", "").split(",") if x.isdigit()}
LISTINGS_PATH = Path(os.environ.get(
    "LISTINGS_PATH", str(BASE.parent / "webapp" / "data" / "listings.json")))
DB_PATH = Path(os.environ.get("STATE_DB", str(BASE / "state.db")))
MAX_NOTIFY_PER_USER = 5   # за один инжест, чтобы не заспамить чат

# ── вотчдог свежести данных (watchdog.py) ──────────────────────────────────
# GH Actions cron фетчера троттлится до 1.5–2.5 ч; вотчдог дёргает
# workflow_dispatch, когда listings.json старше STALE_MIN минут.
# GH_DISPATCH_TOKEN: fine-grained PAT, право Actions Read&Write ТОЛЬКО на
# репо фетчера. Пусто = вотчдог выключен.
GH_DISPATCH_TOKEN = os.environ.get("GH_DISPATCH_TOKEN", "")
FETCHER_REPO = os.environ.get("FETCHER_REPO", "ipostatos/kwadratpl-fetcher")
FETCHER_WORKFLOW = os.environ.get("FETCHER_WORKFLOW", "fetch.yml")
STALE_MIN = int(os.environ.get("STALE_MIN", "35"))
# источники, которые собирает GitHub-фетчер: свежесть меряем по их
# fetched_at, а не по generated_at — ленту каждые 20 мин обновляет VPS-фетчер
# (OLX+Morizon), и по generated_at вотчдог Otodom не дёргал никогда (02.12)
WATCH_SOURCES = [s.strip() for s in os.environ.get("WATCH_SOURCES", "otodom").split(",") if s.strip()]

# ── Google Places (New) — доп. слой оценки локаций (geo.py) ────────────────
# Пусто = слой выключен, инструмент работает на чистом OSM. При заданном ключе
# КАЖДЫЙ живой вызов Places считается в SQLite (places_usage) и жёстко
# блокируется дневным и месячным лимитами — защита от сюрпризов в счёте GCP.
# Дефолты консервативные: 100/день и 2500/мес при free tier ~5000 вызовов
# Nearby Search Pro в месяц — даже полный месячный лимит остаётся бесплатным.
GOOGLE_PLACES_KEY = os.environ.get("GOOGLE_PLACES_KEY", "")
PLACES_DAILY_LIMIT = int(os.environ.get("PLACES_DAILY_LIMIT", "100"))
PLACES_MONTHLY_LIMIT = int(os.environ.get("PLACES_MONTHLY_LIMIT", "2500"))

# ── паблик-чат-фид находок (community.py) ──────────────────────────────────
# Бот должен быть админом группы/супергруппы с правом отправки сообщений.
# Пусто = фича выключена (ничего не постим, ingest её не вызывает). chat_id
# группы — отрицательное число, Telegram отдаёт его в getUpdates/getChat
# после того как бот добавлен в группу (или через любой @getidsbot).
_raw_chat = os.environ.get("COMMUNITY_CHAT_ID", "").strip()
COMMUNITY_CHAT_ID = int(_raw_chat) if _raw_chat.lstrip("-").isdigit() else None
COMMUNITY_LANG = os.environ.get("COMMUNITY_LANG", "ru")

# ── тихие часы (Europe/Warsaw) ─────────────────────────────────────────────
TZ = ZoneInfo("Europe/Warsaw")


def in_quiet(qf, qt, hour=None) -> bool:
    """True, если сейчас внутри тихого окна [qf, qt). Окно может идти через
    полночь (22 → 8). qf == qt или NULL = выключено."""
    if qf is None or qt is None or qf == qt:
        return False
    h = hour if hour is not None else datetime.now(TZ).hour
    return qf <= h < qt if qf < qt else (h >= qf or h < qt)
