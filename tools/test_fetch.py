#!/usr/bin/env python3
# Офлайн-тесты парсеров tools/fetch-olx.py (без сети, только stdlib).
# Запуск: python tools/test_fetch.py
# Образцы — урезанные реальные элементы выдачи Otodom / Morizon (Краков, 02.10.2026).
import importlib.util
import json
import os
import time
import unittest
from datetime import datetime, timezone
import gzip
import io
import tempfile
import urllib.error
from unittest import mock
from unittest.mock import patch

_HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("fetch_olx", os.path.join(_HERE, "fetch-olx.py"))
F = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(F)


def ms(y, mo, d, h=0, mi=0, s=0):
    return int(datetime(y, mo, d, h, mi, s, tzinfo=timezone.utc).timestamp() * 1000)


NOW = ms(2026, 10, 2, 17, 30)

# Otodom searchAds.items[] — формат 10.2026: roomsNumber, dateCreated с Z, tags[]
OTODOM_NEW = {
    "id": 68486707,
    "title": "Jasna kawalerka z balkonem ul. Federowicza, Ruczaj",
    "estate": "FLAT",
    "transaction": "RENT",
    "tags": [{"value": "BALCONY", "weight": 35, "__typename": "AdvertListItemTag"},
             {"value": "PARKING_SPOT", "weight": 15, "__typename": "AdvertListItemTag"},
             {"value": "SECURE_BUILDING", "weight": 10, "__typename": "AdvertListItemTag"}],
    "areaInSquareMeters": 28.4,
    "dateCreated": "2026-10-02T17:18:19Z",
    "createdAtFirst": "2026-10-02T17:18:19+00:00",
    "floorNumber": "THIRD",
    "isPrivateOwner": False,
    "pushedUpAt": None,
    "roomsNumber": "ONE",
    "shortDescription": None,
    "totalPrice": {"value": 2300, "currency": "PLN"},
    "images": [{"medium": "https://example.invalid/m.jpg", "large": "https://example.invalid/l.jpg"}],
    "location": {"address": {"street": {"name": "ul. Federowicza", "number": ""}},
                 "reverseGeocoding": {"locations": [{"locationLevel": "district", "name": "Dębniki"}]}},
    "href": "[lang]/ad/jasna-kawalerka-z-balkonem-ul-federowicza-ruczaj-ID4Dmvj",
}

# Morizon: ld+json Product.offers.offers[] + кусок __NUXT_DATA__ (devalue)
MORIZON_OFFER = {
    "@type": "Offer",
    "image": "https://img1.staticmorizon.com.pl/thumb/x/mieszkanie-na-wynajem-39-m.jpg",
    "name": "Mieszkanie do wynajęcia, 39 m² Krowodrza, Stanisława Skarbińskiego",
    "price": "2300.00",
    "priceCurrency": "PLN",
    "url": "https://www.morizon.pl/oferta/wynajem-mieszkanie-krakow-krowodrza-stanislawa-skarbinskiego-39m2-mzn2048144451",
    "itemOffered": {"@type": "Accommodation", "numberOfRooms": 2, "floorLevel": 3,
                    "floorSize": {"@type": "QuantitativeValue", "value": "39.00", "unitCode": "MTK"}},
}
NUXT_ARR = [
    {"data": 1},
    "/oferta/wynajem-mieszkanie-krakow-krowodrza-stanislawa-skarbinskiego-39m2-mzn2048144451",
    {"addedAt": 3, "refreshedAt": 4, "url": 1, "numberOfRooms": 5},
    "2026-09-23",
    "2026-10-02 15:38:26",
    2,
    {"addedAt": 8, "refreshedAt": 9, "url": 7},
    "/oferta/wynajem-mieszkanie-krakow-xyz-mzn2048144999",
    "2026-10-02",
    "2026-10-02 12:05:00",
]
MORIZON_HTML = ('<html><script type="application/json" data-nuxt-data="nuxt-app" '
                'data-ssr="true" id="__NUXT_DATA__">%s</script></html>' % json.dumps(NUXT_ARR))


class RoomsTest(unittest.TestCase):
    def test_new_format_roomsNumber(self):
        self.assertEqual(F.otodom_rooms({"roomsNumber": "ONE"}), 1)
        self.assertEqual(F.otodom_rooms({"roomsNumber": "TWO"}), 2)
        self.assertEqual(F.otodom_rooms({"roomsNumber": "THREE"}), 3)
        self.assertEqual(F.otodom_rooms({"roomsNumber": "SIX"}), 4)

    def test_old_format_rooms(self):
        self.assertEqual(F.otodom_rooms({"rooms": "TWO"}), 2)
        self.assertEqual(F.otodom_rooms({"rooms": "MORE"}), 4)

    def test_numeric_and_case(self):
        self.assertEqual(F.otodom_rooms({"roomsNumber": 3}), 3)
        self.assertEqual(F.otodom_rooms({"roomsNumber": "2"}), 2)
        self.assertEqual(F.otodom_rooms({"roomsNumber": 7}), 4)
        self.assertEqual(F.otodom_rooms({"roomsNumber": "two"}), 2)

    def test_missing_is_none(self):
        # объявления-комнаты (pokoj) законно без числа комнат
        self.assertIsNone(F.otodom_rooms({}))
        self.assertIsNone(F.otodom_rooms({"roomsNumber": None}))
        self.assertIsNone(F.otodom_rooms({"roomsNumber": "WHATEVER"}))
        self.assertIsNone(F.otodom_rooms({"roomsNumber": 0}))

    def test_normalize_otodom_end_to_end(self):
        row = F.normalize_otodom(OTODOM_NEW, "krakow", "long")
        self.assertEqual(row["rooms"], 1)
        self.assertIs(row["parking"], True)
        self.assertIs(row["balcony"], True)
        self.assertIsNone(row["pets"])
        self.assertEqual(row["ts"], ms(2026, 10, 2, 17, 18, 19))
        self.assertEqual(row["district"], "Dębniki")
        self.assertEqual(row["area"], 28)

    def test_otodom_promo_tile_hpr(self):
        # промо-плитка: тот же лот, id-обёртка, href с hpr/, дата-заглушка
        promo = dict(OTODOM_NEW, id=96848670700067, href="hpr/" + OTODOM_NEW["href"],
                     dateCreated="1999-02-29 00:00:01", createdAtFirst="1999-02-29 00:00:01")
        row = F.normalize_otodom(promo, "krakow", "long")
        self.assertEqual(row["url"], F.normalize_otodom(OTODOM_NEW, "krakow", "long")["url"])
        self.assertNotIn("/hpr/", row["url"])
        self.assertIs(row["tsApprox"], True)
        self.assertNotIn("tsApprox", F.normalize_otodom(OTODOM_NEW, "krakow", "long"))
        ordered = F.otodom_ordered([promo, OTODOM_NEW])
        self.assertEqual(ordered[0]["id"], OTODOM_NEW["id"])

    def test_otodom_no_tags_leaves_parking_none(self):
        item = dict(OTODOM_NEW, tags=[])
        self.assertIsNone(F.normalize_otodom(item, "krakow", "long")["parking"])


class TimeTest(unittest.TestCase):
    def test_explicit_utc_kept(self):
        self.assertEqual(F.parse_ts("2026-10-02T17:18:19Z", NOW), ms(2026, 10, 2, 17, 18, 19))
        self.assertEqual(F.parse_ts("2026-10-02T17:18:19+00:00", NOW), ms(2026, 10, 2, 17, 18, 19))

    def test_explicit_offset_kept(self):
        self.assertEqual(F.parse_ts("2026-10-02T18:00:11+02:00", NOW), ms(2026, 10, 2, 16, 0, 11))

    def test_naive_is_warsaw_summer(self):
        # CEST: 15:38 по Варшаве = 13:38 UTC (раньше считалось 15:38 UTC)
        self.assertEqual(F.parse_ts("2026-10-02 15:38:26", NOW), ms(2026, 10, 2, 13, 38, 26))
        self.assertEqual(F.parse_ts("2026-10-02T15:38:26", NOW), ms(2026, 10, 2, 13, 38, 26))

    def test_naive_is_warsaw_winter(self):
        self.assertEqual(F.parse_ts("2026-01-15 12:00:00", NOW), ms(2026, 1, 15, 11, 0, 0))

    def test_fallback_without_tzdata(self):
        saved = F.WARSAW
        try:
            F.WARSAW = None
            self.assertEqual(F.parse_ts("2026-10-02 15:38:26", NOW), ms(2026, 10, 2, 13, 38, 26))
            self.assertEqual(F.parse_ts("2026-01-15 12:00:00", NOW), ms(2026, 1, 15, 11, 0, 0))
            self.assertEqual(F.parse_ts("2026-10-25 12:00:00", NOW + 10 ** 10), ms(2026, 10, 25, 11, 0, 0))
            self.assertEqual(F.parse_ts("2026-03-29 12:00:00", NOW), ms(2026, 3, 29, 10, 0, 0))
        finally:
            F.WARSAW = saved

    def test_clamp_future_to_now(self):
        self.assertEqual(F.parse_ts("2026-10-02T19:00:00Z", NOW), NOW)
        self.assertEqual(F.parse_ts("2030-01-01 00:00:00", NOW), NOW)

    def test_garbage(self):
        self.assertIsNone(F.parse_ts(None, NOW))
        self.assertIsNone(F.parse_ts("", NOW))
        self.assertIsNone(F.parse_ts("wczoraj", NOW))

    def test_normalize_clamps_future(self):
        item = dict(OTODOM_NEW, dateCreated="2099-01-01T00:00:00Z")
        self.assertLessEqual(F.normalize_otodom(item, "krakow", "long")["ts"], int(time.time() * 1000))

    def test_olx_ts_uses_offset(self):
        offer = {"id": 1, "params": [{"key": "price", "value": {"value": 3000}}],
                 "created_time": "2026-10-02T18:00:00+02:00", "title": "x"}
        self.assertEqual(F.normalize(offer, "krakow", "long")["ts"], ms(2026, 10, 2, 16, 0, 0))


class MorizonTest(unittest.TestCase):
    def test_fetch_supports_standalone_product_and_graph(self):
        product = {"@type": "Product", "offers": {"offers": [MORIZON_OFFER]}}
        typed_list = {"@type": ["Product", "Thing"], "offers": {"offers": [MORIZON_OFFER]}}
        for data in (product, {"@graph": [{"@type": "Organization"}, product]},
                     [{"@type": "BreadcrumbList"}, product], typed_list,
                     {"@graph": [product, product]}):   # дубль лота не размножаем
            with self.subTest(data=data):
                html = '<script type="application/ld+json">%s</script>' % json.dumps(data)
                with patch.object(F, "fetch_html", return_value=html):
                    self.assertEqual(F.fetch_morizon("krakow", "long"), [MORIZON_OFFER])

    def test_fetch_ignores_junk_and_offerless_product(self):
        html = ('<script type="application/ld+json">{bad json</script>'
                '<script type="application/ld+json">"str"</script>'
                '<script type="application/ld+json">{"@type": "Product", "offers": [1]}</script>'
                '<script type="application/ld+json">%s</script>'
                % json.dumps({"@type": "Product", "offers": {"offers": [None, 5, MORIZON_OFFER]}}))
        with patch.object(F, "fetch_html", return_value=html):
            self.assertEqual(F.fetch_morizon("krakow", "long"), [MORIZON_OFFER])

    def test_dates_from_nuxt(self):
        d = F.morizon_dates(MORIZON_HTML)
        self.assertEqual(d["2048144451"], ("2026-09-23", "2026-10-02 15:38:26"))
        self.assertEqual(d["2048144999"], ("2026-10-02", "2026-10-02 12:05:00"))
        self.assertEqual(F.morizon_dates("<html></html>"), {})

    def test_ts_day_precision(self):
        # добавлено раньше, обновлено сегодня -> полночь дня добавления (Варшава)
        self.assertEqual(F.morizon_ts("2026-09-23", "2026-10-02 15:38:26", NOW),
                         (ms(2026, 9, 22, 22, 0, 0), False))
        # добавлено и обновлено в один день -> время обновления
        self.assertEqual(F.morizon_ts("2026-10-02", "2026-10-02 12:05:00", NOW),
                         (ms(2026, 10, 2, 10, 5, 0), False))

    def test_ts_missing_is_approx(self):
        self.assertEqual(F.morizon_ts(None, None, NOW), (NOW, True))

    def test_normalize_morizon(self):
        offer = dict(MORIZON_OFFER, _addedAt="2026-09-23", _refreshedAt="2026-10-02 15:38:26")
        row = F.normalize_morizon(offer, "krakow", "long")
        self.assertEqual(row["id"], "morizon-2048144451")
        self.assertEqual(row["rooms"], 2)
        self.assertEqual(row["area"], 39)
        self.assertEqual(row["ts"], ms(2026, 9, 22, 22, 0, 0))
        self.assertNotIn("tsApprox", row)

    def test_morizon_room_type_ignores_flat_rooms(self):
        offer = dict(MORIZON_OFFER, _addedAt="2026-10-02")
        self.assertIsNone(F.normalize_morizon(offer, "krakow", "room")["rooms"])

    def test_normalize_morizon_without_date(self):
        row = F.normalize_morizon(dict(MORIZON_OFFER), "krakow", "long")
        self.assertIs(row["tsApprox"], True)


class HealthTest(unittest.TestCase):
    def test_summary_states(self):
        st = F.new_source_stats()
        st["olx"]["errors"] = 24
        st["otodom"]["ok"] = 50
        st["morizon"]["ok"] = 10
        st["morizon"]["errors"] = 1
        lines = F.source_summary_lines(st)
        self.assertEqual(len(lines), 3)
        self.assertIn("DOWN", lines[0])
        self.assertIn("OK", lines[1])
        self.assertIn("PARTIAL", lines[2])
        self.assertIn("EMPTY", F.source_summary_lines(F.new_source_stats())[0])

    def test_selected_cities(self):
        self.assertEqual(F.selected_cities(""), list(F.CITIES))
        self.assertEqual(F.selected_cities("krakow, LODZ"), ["krakow", "lodz"])
        self.assertEqual(F.selected_cities("nowhere"), [])


class BlockedTest(unittest.TestCase):
    """403/429 = отказ площадки: без ретраев, источник молчит до след. прогона."""

    def _err(self, code, retry_after=None):
        hdrs = {"Retry-After": retry_after} if retry_after else {}
        return urllib.error.HTTPError("u", code, "x", hdrs, io.BytesIO(b""))

    def test_403_429_not_retried(self):
        for code, ra in ((403, None), (429, "120")):
            with self.subTest(code=code):
                with mock.patch.object(F.urllib.request, "urlopen",
                                       side_effect=self._err(code, ra)) as op, \
                        mock.patch.object(F.time, "sleep") as sl:
                    with self.assertRaises(F.Blocked) as cm:
                        F.fetch("https://x/")
                    self.assertEqual((op.call_count, sl.call_count), (1, 0))
                    self.assertEqual((cm.exception.code, cm.exception.retry_after), (code, ra))
                    self.assertRaises(F.Blocked, F.fetch_html, "https://x/")

    def test_5xx_still_retried(self):
        with mock.patch.object(F.urllib.request, "urlopen", side_effect=self._err(503)) as op, \
                mock.patch.object(F.time, "sleep"):
            with self.assertRaises(urllib.error.HTTPError):
                F.fetch("https://x/", retries=2)
            self.assertEqual(op.call_count, 3)

    def test_blocked_source_stops_after_first_request(self):
        olx = mock.Mock(side_effect=F.Blocked(403))
        moriz = mock.Mock(side_effect=[F.Blocked(429), []])
        with tempfile.TemporaryDirectory() as d, \
                mock.patch.dict(os.environ, {"FETCH_CITIES": "krakow,lodz"}), \
                mock.patch.object(F, "fetch_olx_html", olx), \
                mock.patch.object(F, "fetch_otodom", return_value=[]) as oto, \
                mock.patch.object(F, "fetch_morizon", moriz), \
                mock.patch.object(F.time, "sleep"), \
                mock.patch.object(F.sys, "argv", ["x", os.path.join(d, "l.json")]):
            with self.assertRaises(SystemExit):   # 0 объявлений -> старый файл не трогаем
                F.main()
        self.assertEqual(olx.call_count, 1)        # не 6 городо-категорий
        self.assertEqual(moriz.call_count, 1)
        self.assertEqual(oto.call_count, 4)        # Otodom не заблокирован — работает весь


def olx_ad(i, **over):
    ad = {
        "id": i, "title": "Mieszkanie %d" % i, "url": "https://www.olx.pl/d/oferta/x-ID%d.html" % i,
        "description": "Opis<br />linia 2", "isPromoted": False, "isBusiness": False,
        "createdTime": "2026-11-30T14:22:46+01:00", "lastRefreshTime": "2026-12-01T10:00:00+01:00",
        "price": {"displayValue": "2 500 zł", "regularPrice": {"value": 2500}},
        "map": {"lat": 52.238761, "lon": 21.085532, "radius": 7, "show_detailed": False},
        "location": {"cityId": 17871, "districtName": "Praga-Południe"},
        "user": {"id": 77, "name": "Grażyna", "created": "2011-12-28T19:55:52+01:00"},
        "photos": ["https://ireland.apollo.olxcdn.com:443/v1/files/abc-PL/image;s=4000x2252"],
        "params": [
            {"key": "rooms", "value": "2 pokoje", "normalizedValue": "two"},
            {"key": "m", "value": "44 m²", "normalizedValue": "44"},
            {"key": "floor_select", "value": "Parter", "normalizedValue": "floor_0"},
            {"key": "pets", "value": "Tak", "normalizedValue": "Tak"},
            {"key": "parking", "value": "w garażu", "normalizedValue": ["w garażu"]},
        ],
    }
    ad.update(over)
    return ad


def olx_html(ads, category=15):
    state = {"listing": {"listing": {"pageNumber": 0, "categoryId": category, "ads": ads}},
             "categories": {}}
    # как на живой странице: JSON внутри строкового литерала, < и / спрятаны
    lit = json.dumps(json.dumps(state, ensure_ascii=False), ensure_ascii=False)
    lit = lit.replace("<", "\\u003C").replace("/", "\\u002F")
    return ('<script id="olx-init-config">window.__PRERENDERED_STATE__= %s;\n'
            '        window.__TAURUS__= [];</script>' % lit)


class OlxHtmlTest(unittest.TestCase):
    def fetch(self, ads, city="warszawa", rent_type="long", category=15):
        with mock.patch.object(F, "fetch_html", return_value=olx_html(ads, category)) as fh:
            out = F.fetch_olx_html(city, rent_type)
        return out, fh.call_args[0][0]

    def test_url_is_first_page_sorted_newest(self):
        _, url = self.fetch([olx_ad(1)])
        self.assertEqual(url, "https://www.olx.pl/nieruchomosci/mieszkania/wynajem/warszawa/"
                              "?search%5Border%5D=created_at%3Adesc")
        _, url = self.fetch([], city="lodz", rent_type="room", category=11)
        self.assertIn("/nieruchomosci/stancje-pokoje/lodz/", url)

    def test_skips_promoted_duplicates_and_foreign_city(self):
        ads = [olx_ad(1, isPromoted=True), olx_ad(2), olx_ad(2),
               olx_ad(3, location={"cityId": 8959}), olx_ad(4), "junk", {"title": "no id"}]
        out, _ = self.fetch(ads)
        self.assertEqual([o["id"] for o in out], [2, 4])

    def test_category_mismatch_and_missing_state_raise(self):
        with self.assertRaises(ValueError):
            self.fetch([olx_ad(1)], category=1816)
        with mock.patch.object(F, "fetch_html", return_value="<html>captcha</html>"):
            self.assertRaises(ValueError, F.fetch_olx_html, "warszawa", "long")

    def test_normalize_from_state(self):
        out, _ = self.fetch([olx_ad(5)])
        row = F.normalize(out[0], "warszawa", "long")
        want = {"id": "olx-5", "price": 2500, "oldPrice": None, "rooms": 2, "area": 44,
                "floor": 0, "pets": True, "parking": True, "agency": False,
                "district": "Praga-Południe", "geoPrec": "approx", "lat": 52.23876,
                "ownerId": 77, "ownerSince": 2011, "source": "OLX",
                "photo": "https://ireland.apollo.olxcdn.com:443/v1/files/abc-PL/image;s=640x480"}
        self.assertEqual({k: row[k] for k in want}, want)
        self.assertEqual(row["descr"], "Opis linia 2")             # HTML срезан
        self.assertEqual(row["ts"], F.parse_ts("2026-11-30T14:22:46+01:00"))

    def test_parking_identyfikator_is_not_a_spot(self):
        for nv, want in ((["identyfikator"], False), (["brak"], False),
                         (["identyfikator", "przynależne na ulicy"], True)):
            with self.subTest(nv=nv):
                ad = olx_ad(6, params=[{"key": "parking", "value": "x", "normalizedValue": nv}])
                out, _ = self.fetch([ad])
                self.assertIs(F.normalize(out[0], "warszawa", "long")["parking"], want)

    def test_short_without_flat_params(self):
        out, _ = self.fetch([olx_ad(7, params=[])], rent_type="short", category=1816)
        row = F.normalize(out[0], "warszawa", "short")
        self.assertEqual((row["rooms"], row["area"], row["floor"], row["pets"]), (None,) * 4)

    def test_gzip_body_decoded(self):
        body = olx_html([olx_ad(8)]).encode("utf-8")
        resp = mock.MagicMock()
        resp.__enter__.return_value = resp
        resp.read.side_effect = [gzip.compress(body), b""]
        resp.headers = {"Content-Encoding": "gzip"}
        with mock.patch.object(F.urllib.request, "urlopen", return_value=resp):
            self.assertEqual(F.fetch_html("https://x/"), body.decode("utf-8"))


class OlxDataHonestyTest(unittest.TestCase):
    """Данные OLX без выдумок: этажи-коды, условные цены, копии с Otodom,
    «частник» с пачкой квартир."""

    def norm(self, ad, rent_type="long"):
        with mock.patch.object(F, "fetch_html", return_value=olx_html([ad])):
            out = F.fetch_olx_html("warszawa", rent_type)
        return F.normalize(out[0], "warszawa", rent_type) if out else None

    def test_floor_codes_without_number(self):
        for nv, want in (("floor_0", 0), ("floor_3", 3), ("floor_10", 10),
                         ("floor_11", None), ("floor_17", None), ("floor_-1", None)):
            with self.subTest(nv=nv):
                ad = olx_ad(1, params=[{"key": "floor_select", "value": "x", "normalizedValue": nv}])
                self.assertEqual(self.norm(ad)["floor"], want)

    def test_free_and_exchange_dropped(self):
        for flag in ("free", "exchange"):
            with self.subTest(flag=flag):
                ad = olx_ad(2, price={"regularPrice": {"value": 1500}, flag: True})
                self.assertIsNone(self.norm(ad))
        self.assertEqual(self.norm(olx_ad(3, price={"regularPrice": {"value": 1500},
                                                     "free": False, "exchange": False}))["price"], 1500)

    def test_ext_url_carried(self):
        ad = olx_ad(4, externalUrl="https://www.otodom.pl/pl/oferta/ladne-2-pok-ID4xYz")
        self.assertEqual(self.norm(ad)["extUrl"], "https://www.otodom.pl/pl/oferta/ladne-2-pok-ID4xYz")
        self.assertIsNone(self.norm(olx_ad(5))["extUrl"])

    def test_exact_dedup_by_ext_url(self):
        olx = row(1, "OLX", price=2000, area=40)
        olx["extUrl"] = "https://www.otodom.pl/pl/oferta/ladne-2-pok-ID4xYz?utm=olx"
        # другая цена и площадь — по корзинам не склеилось бы, а это та же квартира
        oto = row(2, "Otodom", price=2100, area=55)
        oto["url"] = "https://www.otodom.pl/pl/oferta/LADNE-2-pok-ID4xYz"
        other = row(3, "Otodom", price=2100, area=55)
        other["url"] = "https://www.otodom.pl/pl/oferta/inne-ID9"
        out = F.dedup([olx, oto, other])
        self.assertEqual(sorted(l["id"] for l in out), ["olx-1", "otodom-3"])

    def test_ext_url_not_otodom_ignored(self):
        olx = row(1, "OLX", price=2000)
        olx["extUrl"] = "https://example.com/oferta/x"
        oto = row(2, "Otodom", price=3000)
        oto["url"] = "https://example.com/oferta/x"
        self.assertEqual(len(F.dedup([olx, oto])), 2)

    def test_private_with_many_listings_unknown(self):
        rows = []
        for i in range(4):
            r = row(i, "OLX", price=2000 + i)
            r.update(ownerId=7, agency=False)
            rows.append(r)
        solo = row(9, "OLX", price=2500)
        solo.update(ownerId=8, agency=False)
        biz = row(10, "OLX", price=2600)
        biz.update(ownerId=7, agency=True)
        out = {l["id"]: l["agency"] for l in F.mark_private(rows + [solo, biz])}
        self.assertEqual([out["olx-%d" % i] for i in range(4)], [None] * 4)
        self.assertIs(out["olx-9"], False)
        self.assertIs(out["olx-10"], True)        # «фирму» не трогаем
        pair = [row(11, "OLX"), row(12, "OLX", price=2100)]
        for r in pair:
            r.update(ownerId=5, agency=False)
        self.assertEqual([l["agency"] for l in F.mark_private(pair)], [False, False])


def row(i, source, price=2000, area=40, city="krakow", type_="long"):
    return {"id": "%s-%d" % (source.lower(), i), "source": source, "city": city, "type": type_,
            "price": price, "area": area, "rooms": 2, "district": "Krowodrza",
            "title": "t%d" % i, "photo": None, "ts": 1700000000000 + i, "agency": None}


class SplitMergeTest(unittest.TestCase):
    """Фетчер разделён: OLX+Morizon с VPS, Otodom с GitHub. Каждый берёт текущую
    ленту, оставляет чужие источники, добавляет свои и дедупит всё вместе."""

    NOW = datetime(2026, 12, 2, 12, 0, tzinfo=timezone.utc)

    def base(self, fetched_at=None):
        return {"generated_at": "2026-12-02T11:00:00+00:00",
                "fetched_at": fetched_at if fetched_at is not None else
                {"olx": "2026-12-02T11:30:00+00:00", "otodom": "2026-12-02T11:40:00+00:00",
                 "morizon": "2026-12-02T11:30:00+00:00"},
                "sources": {"olx": {"ok": 5, "errors": 0}, "otodom": {"ok": 7, "errors": 0},
                            "morizon": {"ok": 3, "errors": 0}},
                "listings": [row(1, "OLX"), row(2, "Otodom", price=3000), row(3, "Morizon", price=4000)]}

    def test_selected_sources(self):
        self.assertEqual(F.selected_sources(""), ["olx", "otodom", "morizon"])
        self.assertEqual(F.selected_sources("morizon, OLX,nope"), ["olx", "morizon"])

    def test_merge_keeps_foreign_and_carries_health(self):
        stats = F.new_source_stats()
        stats["otodom"]["ok"] = 9
        keep, fetched, _ = F.merge_foreign(self.base(), ["otodom"], stats, now=self.NOW)
        self.assertEqual(sorted(l["id"] for l in keep), ["morizon-3", "olx-1"])
        self.assertEqual(stats["olx"], {"ok": 5, "errors": 0})        # здоровье чужого как было
        self.assertEqual(fetched["otodom"], "2026-12-02T12:00:00+00:00")   # свой — сейчас
        self.assertEqual(fetched["olx"], "2026-12-02T11:30:00+00:00")

    def test_stale_foreign_source_dropped(self):
        old = {"olx": "2026-12-02T01:00:00+00:00", "otodom": "2026-12-02T11:40:00+00:00",
               "morizon": "2026-12-02T11:30:00+00:00"}
        stats = F.new_source_stats()
        stats["otodom"]["ok"] = 1
        keep, fetched, _ = F.merge_foreign(self.base(old), ["otodom"], stats, now=self.NOW)
        self.assertEqual([l["id"] for l in keep], ["morizon-3"])       # VPS-фетчер молчит >6ч
        self.assertNotIn("olx", fetched)

    def test_legacy_file_without_fetched_at_uses_generated_at(self):
        b = self.base({})
        stats = F.new_source_stats()
        stats["olx"]["ok"] = stats["morizon"]["ok"] = 1
        keep, _, _ = F.merge_foreign(b, ["olx", "morizon"], stats, now=self.NOW)
        self.assertEqual([l["id"] for l in keep], ["otodom-2"])

    def test_own_source_without_rows_keeps_old_stamp(self):
        stats = F.new_source_stats()            # otodom ok=0 (лёг) — штамп не обновляем
        _, fetched, _ = F.merge_foreign(self.base(), ["otodom"], stats, now=self.NOW)
        self.assertEqual(fetched["otodom"], "2026-12-02T11:40:00+00:00")

    def relative_to_now(self, base):
        """main() живёт по настоящим часам: штампы базы сдвигаем так, чтобы их
        возраст относительно «сейчас» был тем же, что относительно NOW (иначе
        тесты протухают через MERGE_TTL_H после NOW)."""
        shift = datetime.now(timezone.utc) - self.NOW

        def mv(v):
            return (datetime.fromisoformat(v) + shift).isoformat(timespec="seconds")
        b = json.loads(json.dumps(base))
        if b.get("generated_at"):
            b["generated_at"] = mv(b["generated_at"])
        for key in ("fetched_at", "fetched_parts"):
            if b.get(key):
                b[key] = {k: mv(v) for k, v in b[key].items()}
        return b

    def run_main(self, env, base=None, **fetchers):
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "l.json")
            env = dict(env)
            if base is not None:
                base = self.relative_to_now(base)
                src = os.path.join(d, "base.json")
                with open(src, "w", encoding="utf-8") as f:
                    json.dump(base, f)
                env["MERGE_FROM"] = src
            mocks = {name: mock.Mock(**spec) for name, spec in fetchers.items()}
            with mock.patch.dict(os.environ, env), \
                    mock.patch.object(F.time, "sleep"), \
                    mock.patch.object(F.sys, "argv", ["x", out]), \
                    mock.patch.multiple(F, **mocks):
                code = None
                try:
                    F.main()
                except SystemExit as e:
                    code = e.code
                data = json.load(open(out, encoding="utf-8")) if os.path.exists(out) else None
            return code, data, mocks

    def test_partial_run_fetches_only_its_sources_and_merges(self):
        fresh = dict(MORIZON_OFFER)
        code, data, m = self.run_main(
            {"FETCH_CITIES": "krakow", "FETCH_SOURCES": "otodom,morizon"},
            base=self.base(),
            fetch_olx_html={"side_effect": AssertionError("OLX must not be touched")},
            fetch_otodom={"return_value": []},
            fetch_morizon={"return_value": [fresh]})
        self.assertIsNone(code)
        self.assertEqual(m["fetch_olx_html"].call_count, 0)
        srcs = {l["source"] for l in data["listings"]}
        # OLX из базы, Morizon свежий, Otodom вернул пусто — держим прежние из базы
        self.assertEqual(srcs, {"OLX", "Morizon", "Otodom"})
        self.assertNotIn("morizon-3", [l["id"] for l in data["listings"]])   # старый Morizon заменён
        self.assertIn("fetched_at", data)

    def test_unreadable_merge_base_does_not_post(self):
        with mock.patch.dict(os.environ, {"MERGE_FROM": "/nonexistent/x.json",
                                          "FETCH_SOURCES": "otodom"}), \
                mock.patch.object(F, "fetch_otodom") as oto:
            with self.assertRaises(SystemExit) as cm:
                F.main()
        self.assertEqual(cm.exception.code, 1)
        oto.assert_not_called()

    def test_own_sources_empty_does_not_repost_foreign(self):
        code, data, _ = self.run_main(
            {"FETCH_CITIES": "krakow", "FETCH_SOURCES": "otodom"}, base=self.base(),
            fetch_otodom={"side_effect": F.Blocked(403)})
        self.assertEqual((code, data), (1, None))




class DeadlineTest(unittest.TestCase):
    """Зависший прогон (02.12: 10 мин без ответа, systemd убил всё): потолок
    на ответ и на прогон, собранное до потолка уходит."""

    def test_slow_response_capped(self):
        resp = mock.MagicMock()
        resp.__enter__.return_value = resp
        resp.read.side_effect = [b"x" * 10] * 1000
        resp.headers = {}
        clock = iter(range(0, 100000, 7))
        with mock.patch.object(F.urllib.request, "urlopen", return_value=resp),                 mock.patch.object(F.time, "monotonic", lambda: next(clock)),                 mock.patch.object(F.time, "sleep"):
            self.assertRaises(TimeoutError, F.fetch_html, "https://x/", 0)

    def test_run_deadline_stops_sources_and_keeps_collected(self):
        clock = [0.0]

        def slow_morizon(city, rent):
            clock[0] += 100           # каждый запрос «длится» 100 с
            return [dict(MORIZON_OFFER)] if city == "krakow" else []

        with tempfile.TemporaryDirectory() as d,                 mock.patch.dict(os.environ, {"FETCH_CITIES": "krakow,lodz,gdansk",
                                             "FETCH_SOURCES": "morizon",
                                             "FETCH_DEADLINE_S": "150"}),                 mock.patch.object(F, "fetch_morizon", side_effect=slow_morizon) as mz,                 mock.patch.object(F.time, "monotonic", lambda: clock[0]),                 mock.patch.object(F.time, "sleep"),                 mock.patch.object(F.sys, "argv", ["x", os.path.join(d, "l.json")]):
            F.main()
            data = json.load(open(os.path.join(d, "l.json"), encoding="utf-8"))
        self.assertEqual(mz.call_count, 2)                 # третий запрос уже за потолком
        self.assertEqual({l["source"] for l in data["listings"]}, {"Morizon"})



class SlowSourceTest(unittest.TestCase):
    """02.12: Morizon отвечал по минуте — 4 таймаута, 330 объявлений выпали."""
    NOW, base, run_main = SplitMergeTest.NOW, SplitMergeTest.base, SplitMergeTest.run_main
    relative_to_now = SplitMergeTest.relative_to_now

    def test_own_source_without_rows_kept_from_base(self):
        stats = F.new_source_stats()
        stats["olx"]["ok"] = 5                     # OLX собрался, Morizon — ноль
        stats["morizon"]["errors"] = 2
        keep, fetched, _ = F.merge_foreign(self.base(), ["olx", "morizon"], stats, now=self.NOW)
        self.assertEqual(sorted(l["id"] for l in keep), ["morizon-3", "otodom-2"])
        self.assertEqual(stats["morizon"], {"ok": 0, "errors": 2})   # здоровье честно DOWN
        self.assertEqual(fetched["morizon"], "2026-12-02T11:30:00+00:00")  # штамп старый

    def test_two_timeouts_in_a_row_stop_source(self):
        code, data, m = self.run_main(
            {"FETCH_CITIES": "krakow,lodz,gdansk", "FETCH_SOURCES": "olx,morizon"},
            base=self.base(),
            fetch_olx_html={"return_value": [olx_ad(9)]},
            normalize={"side_effect": lambda o, c, t: row(100 + len(c) * 10 + len(t), "OLX", city=c)},
            fetch_morizon={"side_effect": TimeoutError("The read operation timed out")})
        self.assertEqual(m["fetch_morizon"].call_count, 2)        # не 6
        self.assertIn("morizon-3", [l["id"] for l in data["listings"]])  # старые на месте

    def test_two_5xx_in_a_row_stop_source(self):
        err = urllib.error.HTTPError("u", 503, "Service Unavailable", {}, io.BytesIO(b""))
        code, data, m = self.run_main(
            {"FETCH_CITIES": "krakow,lodz,gdansk", "FETCH_SOURCES": "olx,morizon"},
            base=self.base(),
            fetch_olx_html={"return_value": [olx_ad(9)]},
            normalize={"side_effect": lambda o, c, t: row(100 + len(c) * 10 + len(t), "OLX", city=c)},
            fetch_morizon={"side_effect": err})
        self.assertEqual(m["fetch_morizon"].call_count, 2)

    # ── удержание по частям: прогон дошёл не до всех городов ──
    def part_base(self, parts=None):
        b = self.base()
        b["listings"] = [row(1, "OLX"), row(3, "Morizon", city="krakow"),
                         row(4, "Morizon", city="lodz"), row(5, "Morizon", city="lodz", type_="room")]
        if parts is not None:
            b["fetched_parts"] = parts
        return b

    def test_partial_source_keeps_unfetched_cities(self):
        stats = F.new_source_stats()
        stats["morizon"]["ok"] = 4                 # Краков собран, Лодзь — нет (дедлайн)
        done = {"morizon/krakow/long", "morizon/krakow/room"}
        expected = done | {"morizon/lodz/long", "morizon/lodz/room"}
        keep, fetched, parts = F.merge_foreign(self.part_base(), ["morizon"], stats,
                                               now=self.NOW, done=done, expected=expected)
        ids = sorted(l["id"] for l in keep)
        self.assertEqual(ids, ["morizon-4", "morizon-5", "olx-1"])  # старый Краков заменён
        self.assertEqual(parts["morizon/krakow/long"], "2026-12-02T12:00:00+00:00")
        self.assertEqual(parts["morizon/lodz/long"], "2026-12-02T11:30:00+00:00")  # из fetched_at
        self.assertEqual(fetched["morizon"], "2026-12-02T12:00:00+00:00")

    def test_unfetched_part_dropped_when_its_own_stamp_stale(self):
        # источник жив каждый прогон, но Лодзь не собиралась 7 ч — не держим вечно
        stats = F.new_source_stats()
        stats["morizon"]["ok"] = 4
        done = {"morizon/krakow/long", "morizon/krakow/room"}
        expected = done | {"morizon/lodz/long", "morizon/lodz/room"}
        parts = {"morizon/lodz/long": "2026-12-02T05:00:00+00:00",
                 "morizon/lodz/room": "2026-12-02T11:50:00+00:00",
                 "morizon/gdansk/long": "2026-12-02T11:50:00+00:00"}   # город больше не собираем
        keep, _, out = F.merge_foreign(self.part_base(parts), ["morizon"], stats,
                                       now=self.NOW, done=done, expected=expected)
        self.assertEqual(sorted(l["id"] for l in keep if l["source"] == "Morizon"), ["morizon-5"])
        self.assertNotIn("morizon/lodz/long", out)
        self.assertNotIn("morizon/gdansk/long", out)
        self.assertEqual(out["morizon/lodz/room"], "2026-12-02T11:50:00+00:00")

    def test_foreign_parts_pass_through(self):
        stats = F.new_source_stats()
        stats["otodom"]["ok"] = 1
        parts = {"morizon/lodz/long": "2026-12-02T11:50:00+00:00"}
        _, _, out = F.merge_foreign(self.part_base(parts), ["otodom"], stats, now=self.NOW,
                                    done={"otodom/krakow/long"}, expected={"otodom/krakow/long"})
        self.assertEqual(out["morizon/lodz/long"], "2026-12-02T11:50:00+00:00")
        self.assertEqual(out["otodom/krakow/long"], "2026-12-02T12:00:00+00:00")

    def test_deadline_run_keeps_unfetched_cities_end_to_end(self):
        clock = [0.0]

        def slow_morizon(city, rent):
            clock[0] += 100
            return [dict(MORIZON_OFFER)] if city == "krakow" else []

        with mock.patch.object(F.time, "monotonic", lambda: clock[0]):
            code, data, m = self.run_main(
                {"FETCH_CITIES": "krakow,lodz", "FETCH_SOURCES": "morizon",
                 "FETCH_DEADLINE_S": "150"},
                base=self.part_base(), fetch_morizon={"side_effect": slow_morizon})
        self.assertIsNone(code)
        self.assertEqual(m["fetch_morizon"].call_count, 2)        # только Краков
        ids = {l["id"] for l in data["listings"]}
        self.assertTrue({"morizon-4", "morizon-5"} <= ids)        # Лодзь из базы
        self.assertNotIn("morizon-3", ids)                         # Краков свежий
        self.assertIn("morizon/krakow/room", data["fetched_parts"])
        self.assertIn("morizon/lodz/long", data["fetched_parts"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
