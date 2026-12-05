# ===========================================================================
# GET /api/stats/cities — публичная сводка цен по городам для сайта kwadratpl.pl.
# Только агрегаты: медианы и счётчики по группам с выборкой ≥ MIN_GROUP
# (как «справедливая цена» в webapp/js/price.js). Сами объявления, ссылки и
# источники наружу не отдаём. Пересчёт — только когда меняется listings.json.
# ===========================================================================
import json
import os
import re
import statistics
from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from config import LISTINGS_PATH

router = APIRouter()

MIN_GROUP = 6                       # меньше — медиана шумная, не публикуем
BARTER = re.compile(r"w zamian za (opiek|pomoc)", re.I)
# вменяемые границы цены в месяц: отсекаем «1 zł», продажу, посуточные цены
PRICE_RANGE = {"long": (800, 40000), "room": (300, 6000)}
AREA_RANGE = (10, 300)              # м² для цены за метр

_cache: dict = {"mtime": None, "data": None}


def _med(vals):
    return round(statistics.median(vals)) if vals else None


def _rooms_key(r):
    try:
        r = int(r)
    except (TypeError, ValueError):
        return None
    if r <= 0:
        return None
    return "3+" if r >= 3 else str(r)


def compute(payload: dict) -> dict:
    groups: dict = {}
    for l in payload.get("listings") or []:
        t = l.get("type")
        if t not in PRICE_RANGE:
            continue
        price = l.get("price")
        if not isinstance(price, (int, float)):
            continue
        lo, hi = PRICE_RANGE[t]
        if not lo <= price <= hi or BARTER.search(l.get("title") or ""):
            continue
        city = l.get("city")
        if not city:
            continue
        area = l.get("area")
        ppm = price / area if isinstance(area, (int, float)) and AREA_RANGE[0] <= area <= AREA_RANGE[1] else None
        g = groups.setdefault(city, {}).setdefault(t, {"p": [], "ppm": [], "rooms": {}, "d": {}})
        g["p"].append(price)
        if ppm is not None and t == "long":
            g["ppm"].append(ppm)
        if t == "long":
            rk = _rooms_key(l.get("rooms"))
            if rk:
                g["rooms"].setdefault(rk, []).append(price)
        d = l.get("district")
        if d:
            dg = g["d"].setdefault(d, {"p": [], "ppm": []})
            dg["p"].append(price)
            if ppm is not None and t == "long":
                dg["ppm"].append(ppm)

    cities = {}
    for city, types in groups.items():
        out = {}
        for t, g in types.items():
            if len(g["p"]) < MIN_GROUP:
                continue
            item = {"n": len(g["p"]), "price": _med(g["p"])}
            if t == "long":
                item["ppm"] = _med(g["ppm"]) if len(g["ppm"]) >= MIN_GROUP else None
                item["by_rooms"] = {k: {"n": len(v), "price": _med(v)}
                                    for k, v in sorted(g["rooms"].items()) if len(v) >= MIN_GROUP}
            dists = []
            for name, dg in g["d"].items():
                if len(dg["p"]) < MIN_GROUP:
                    continue
                row = {"name": name, "n": len(dg["p"]), "price": _med(dg["p"])}
                if t == "long":
                    row["ppm"] = _med(dg["ppm"]) if len(dg["ppm"]) >= MIN_GROUP else None
                dists.append(row)
            item["districts"] = sorted(dists, key=lambda r: (-r["n"], r["name"]))
            out[t] = item
        if out:
            cities[city] = out
    return {"generated_at": payload.get("generated_at"), "min_group": MIN_GROUP, "cities": cities}


@router.get("/api/stats/cities")
def city_stats():
    try:
        mtime = os.stat(LISTINGS_PATH).st_mtime
    except OSError:
        return JSONResponse({"generated_at": None, "min_group": MIN_GROUP, "cities": {}})
    if _cache["mtime"] != mtime:
        try:
            with open(LISTINGS_PATH, encoding="utf-8") as f:
                payload = json.load(f)
        except (OSError, ValueError):
            payload = {}
        data = compute(payload if isinstance(payload, dict) else {})
        if not data["generated_at"]:
            data["generated_at"] = datetime.fromtimestamp(mtime, timezone.utc).isoformat()
        _cache.update(mtime=mtime, data=data)
    return JSONResponse(_cache["data"], headers={"Cache-Control": "public, max-age=600"})
