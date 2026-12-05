"""/api/stats/cities: только агрегаты, выборка ≥ MIN_GROUP, мусор отсекается."""
import json
import os

import pytest

from routers import stats


def _l(i, **kw):
    base = {"id": f"x{i}", "city": "warszawa", "type": "long", "price": 3000, "area": 50,
            "rooms": 2, "district": "Mokotów", "title": "Mieszkanie", "url": "https://e.x/1"}
    base.update(kw)
    return base


def test_compute_medians_and_min_group():
    L = [_l(i, price=3000 + i * 100) for i in range(7)]            # 3000..3600
    L += [_l(100 + i, district="Wola") for i in range(3)]           # 3 < MIN_GROUP
    L += [_l(200 + i, type="room", price=1500, area=None, rooms=None) for i in range(6)]
    d = stats.compute({"generated_at": "2026-12-05T10:00:00Z", "listings": L})
    w = d["cities"]["warszawa"]
    assert w["long"]["n"] == 10
    assert w["long"]["price"] == 3150            # медиана 7 + 3×3000
    assert w["long"]["by_rooms"]["2"]["n"] == 10
    names = [r["name"] for r in w["long"]["districts"]]
    assert names == ["Mokotów"]                  # Wola: 3 объявления — не публикуем
    assert w["room"]["price"] == 1500 and "ppm" not in w["room"]
    assert d["generated_at"] == "2026-12-05T10:00:00Z"


def test_compute_filters_junk():
    L = [_l(i) for i in range(6)]
    L += [_l(10, price=1), _l(11, price=500000), _l(12, type="short", price=200),
          _l(13, title="Pokój w zamian za opiekę"), _l(14, price="3000")]
    w = stats.compute({"listings": L})["cities"]["warszawa"]["long"]
    assert w["n"] == 6 and w["price"] == 3000 and w["ppm"] == 60


def test_compute_small_city_hidden():
    d = stats.compute({"listings": [_l(i, city="zakopane") for i in range(5)]})
    assert d["cities"] == {}


@pytest.mark.asyncio
async def test_endpoint_returns_aggregates_only(client):
    L = [_l(i) for i in range(6)]
    with open(os.environ["LISTINGS_PATH"], "w", encoding="utf-8") as f:
        json.dump({"generated_at": "2026-12-05T10:00:00Z", "listings": L}, f)
    r = await client.get("/api/stats/cities")
    assert r.status_code == 200
    body = r.text
    assert "https://e.x" not in body and '"x0"' not in body   # объявления не утекают
    assert r.json()["cities"]["warszawa"]["long"]["n"] == 6
