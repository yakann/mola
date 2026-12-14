"""Google Routes ve Places (New). Her istek günlük kotadan düşer.

Google koşulları: yalnızca place_id süresiz saklanabilir. Buradaki hiçbir sonuç
diske ya da veritabanına yazılmaz; kısa süre bellekte durur.
"""

import os
import urllib.parse
from datetime import datetime, timedelta, timezone

from ortak import ServisYok, bellekten, cizgi_coz, istek, kota_dolu, kotadan_al

ROTA_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
PLACES = "https://places.googleapis.com/v1/places"
GUNLUK_SINIR = 500
BELLEK_SN = 10 * 60

# İlk liste: yalnızca "Pro" alanlar. currentOpeningHours ve rating istemek bütün aramayı
# pahalı sınıfa (Enterprise) taşır; onlar yalnızca yer_ayrinti'da.
ARAMA_ALANLARI = "places.id,places.displayName,places.location,places.primaryTypeDisplayName"
AYRINTI_ALANLARI = "rating,userRatingCount,currentOpeningHours"


def anahtar_var() -> bool:
    return bool(os.environ.get("GOOGLE_SERVER_KEY"))


def _sinir() -> int:
    return int(os.environ.get("GOOGLE_GUNLUK_SINIR", GUNLUK_SINIR))


def kullanilabilir() -> bool:
    """Anahtar var ve sunucunun günlük hakkı bitmemiş."""
    return anahtar_var() and not kota_dolu("google", _sinir(), "%Y-%m-%d")


def _google(url: str, alanlar: str | None, govde: dict | None = None) -> dict:
    anahtar = os.environ.get("GOOGLE_SERVER_KEY")
    if not anahtar:
        raise ServisYok
    kotadan_al("google", _sinir(), "%Y-%m-%d")
    basliklar = {"X-Goog-Api-Key": anahtar}
    if alanlar:
        basliklar["X-Goog-FieldMask"] = alanlar
    return istek(url, govde, basliklar)


def rota(bas, son) -> tuple[list, float]:
    """(noktalar, trafiksiz sürüş süresi sn)."""
    def nokta(p):
        return {"location": {"latLng": {"latitude": p[0], "longitude": p[1]}}}

    yanit = _google(ROTA_URL, "routes.duration,routes.polyline.encodedPolyline",
                    {"origin": nokta(bas), "destination": nokta(son), "travelMode": "DRIVE"})
    try:
        yol = yanit["routes"][0]
        return cizgi_coz(yol["polyline"]["encodedPolyline"]), float(yol["duration"].rstrip("s"))
    except (KeyError, IndexError, ValueError):
        raise ServisYok from None


def bacaklar(noktalar: list) -> list[tuple[float, float]]:
    """Ara noktalı rotanın bacakları: (sn, m). "dur" işaretli nokta istasyondur: araç yolun
    o tarafında durur. "yon" rota noktasının gidiş yönü (sideOfRoad ile birlikte verilemez)."""
    def nokta(n):
        konum = {"latLng": {"latitude": n["lat"], "longitude": n["lon"]}}
        if n.get("yon") is not None:
            konum["heading"] = n["yon"]
        return {"location": konum} | ({"vehicleStopover": True, "sideOfRoad": True} if n.get("dur") else {})

    yanit = _google(ROTA_URL, "routes.legs.duration,routes.legs.distanceMeters",
                    {"origin": nokta(noktalar[0]), "destination": nokta(noktalar[-1]),
                     "intermediates": [nokta(n) for n in noktalar[1:-1]], "travelMode": "DRIVE"})
    try:
        return [(float(b.get("duration", "0s").rstrip("s")), b.get("distanceMeters", 0))
                for b in yanit["routes"][0]["legs"]]
    except (KeyError, IndexError, ValueError):
        raise ServisYok from None


def adres_oner(metin: str, oturum: str) -> list[dict]:
    yanit = _google(f"{PLACES}:autocomplete", None,
                    {"input": metin, "sessionToken": oturum, "includedRegionCodes": ["tr"], "languageCode": "tr"})
    oneriler = (s.get("placePrediction") or {} for s in yanit.get("suggestions", []))
    return [{"placeId": p["placeId"], "metin": p["text"]["text"]} for p in oneriler if p.get("placeId")]


def yer_konumu(place_id: str, oturum: str) -> tuple[float, float]:
    """Seçilen önerinin koordinatı. Bu istek otomatik tamamlama oturumunu kapatır."""
    def sor():
        q = urllib.parse.urlencode({"sessionToken": oturum})
        yanit = _google(f"{PLACES}/{place_id}?{q}", "location")
        try:
            return yanit["location"]["latitude"], yanit["location"]["longitude"]
        except KeyError:
            raise ServisYok from None

    return bellekten(("konum", place_id), BELLEK_SN, sor)


def rota_boyunca_ara(sorgu: str, cizgi: str, tur: str | None = None, yalniz_acik: bool = False) -> list[dict]:
    def sor():
        govde = {"textQuery": sorgu, "languageCode": "tr", "regionCode": "TR",
                 "searchAlongRouteParameters": {"polyline": {"encodedPolyline": cizgi}}}
        if tur:
            govde |= {"includedType": tur, "strictTypeFiltering": True}
        if yalniz_acik:
            govde["openNow"] = True  # süzgeç; alan istemediğimiz için pahalı sınıfa geçmez
        yanit = _google(f"{PLACES}:searchText", ARAMA_ALANLARI, govde)
        return [{"placeId": p["id"], "ad": p["displayName"]["text"],
                 "tur": (p.get("primaryTypeDisplayName") or {}).get("text"),
                 "lat": p["location"]["latitude"], "lon": p["location"]["longitude"]}
                for p in yanit.get("places", []) if p.get("id") and p.get("displayName") and p.get("location")]

    return bellekten(("ara", sorgu, tur, yalniz_acik, cizgi), BELLEK_SN, sor)


def gezilecek_ara(cizgi: str) -> list[dict]:
    """Rota parçası boyunca görülecek yer adayları. Tek istek; alanlar Pro sınıfında kalır."""
    def sor():
        govde = {"textQuery": "tarihi yer, müze, doğal güzellik", "languageCode": "tr", "regionCode": "TR",
                 "searchAlongRouteParameters": {"polyline": {"encodedPolyline": cizgi}}}
        yanit = _google(f"{PLACES}:searchText", "places.id,places.displayName,places.location,places.types", govde)
        return [{"placeId": p["id"], "ad": p["displayName"]["text"], "turler": p.get("types") or [],
                 "lat": p["location"]["latitude"], "lon": p["location"]["longitude"]}
                for p in yanit.get("places", []) if p.get("id") and p.get("displayName") and p.get("location")]

    return bellekten(("gezi", cizgi), BELLEK_SN, sor)


def yakindaki_otogaz(lat: float, lon: float) -> list[tuple[str, float, float]]:
    """Noktanın ~150 m çevresinde "otogaz" aramasına uyan akaryakıt istasyonları: (ad, lat, lon)."""
    def sor():
        kutu = {"low": {"latitude": lat - 0.0014, "longitude": lon - 0.0018},
                "high": {"latitude": lat + 0.0014, "longitude": lon + 0.0018}}
        govde = {"textQuery": "otogaz", "languageCode": "tr", "regionCode": "TR", "includedType": "gas_station",
                 "strictTypeFiltering": True, "locationRestriction": {"rectangle": kutu}}
        yanit = _google(f"{PLACES}:searchText", "places.displayName,places.location", govde)
        return [(p["displayName"]["text"], p["location"]["latitude"], p["location"]["longitude"])
                for p in yanit.get("places", []) if p.get("displayName") and p.get("location")]

    return bellekten(("otogaz", lat, lon), BELLEK_SN, sor)


def yer_ayrinti(place_id: str) -> dict:
    """Pahalı alanlar: yalnızca kullanıcı bir yeri açınca."""
    def sor():
        yanit = _google(f"{PLACES}/{place_id}?languageCode=tr", AYRINTI_ALANLARI)
        saat = yanit.get("currentOpeningHours") or {}
        gunler = saat.get("weekdayDescriptions") or []
        bugun = datetime.now(timezone(timedelta(hours=3))).weekday()  # liste pazartesiden başlar
        return {"puan": yanit.get("rating"), "yorumSayisi": yanit.get("userRatingCount"),
                "acik": saat.get("openNow"), "saatler": gunler[bugun] if len(gunler) == 7 else None}

    return bellekten(("ayrinti", place_id), BELLEK_SN, sor)
