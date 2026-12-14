"""Önümüzdeki yemek ve tuvalet adayları: Google'dan yer, sapma ve süre kendi hesabımızdan.

Listedeki sapma kuş uçuşu tahmindir ("~"); gerçek yol yalnızca kullanıcı yeri açınca sorulur (/yer).

Google'a rotanın yalnızca önümüzdeki parçası gönderilir.
"""

import math

import fiyat
import google_api
import sapma
import yakit_fiyat
from corridor import cumulative_km, haversine, point_to_route
from ortak import ServisYok, cizgi_yap

YEMEK_DK = 40
TUVALET_DK = 60
YEMEK_EN_UZAK_KM = 3.0
TUVALET_EN_UZAK_KM = 2.0
SARJ_YAKIN_KM = 0.5       # "yemekteyken şarj": istasyon yürüme mesafesinde
TUVALET_SARJ_KM = 0.3
SAPMA_HIZI_KMS = 40
TUR_BASINA = 2
GECE_TURLERI = {"akaryakit", "otoyol-tesisi"}

# (bizim tür, Google türü, arama metni)
TUVALET_TURLERI = [
    ("akaryakit", "gas_station", "akaryakıt istasyonu"),
    ("otoyol-tesisi", "rest_stop", "dinlenme tesisi"),
    ("cami", "mosque", "cami"),
    ("avm", "shopping_mall", "alışveriş merkezi"),
]


def kesit(noktalar: list, surus_dk: float, konum_km: float, dakika: int) -> tuple[list, float]:
    """(konumdan itibaren `dakika` sürüşlük rota parçası, dakikada km)."""
    toplamlar = cumulative_km(noktalar)
    km_dk = toplamlar[-1] / surus_dk
    son = konum_km + dakika * km_dk
    bas = next((i for i, t in enumerate(toplamlar) if t >= konum_km), len(noktalar) - 1)
    bas = min(bas, len(noktalar) - 2)
    bit = next((i for i, t in enumerate(toplamlar) if t >= son), len(noktalar) - 1)
    return noktalar[bas:max(bit, bas + 1) + 1], km_dk


def sapma_dk(uzaklik_km: float) -> int:
    """Gidiş dönüş; yol kuş uçuşundan %30 uzun sayılır."""
    return 0 if uzaklik_km < 0.2 else math.ceil(uzaklik_km * 2 * 1.3 / SAPMA_HIZI_KMS * 60)


def _yakin_dc(yer: dict, istasyonlar: list, en_uzak_km: float) -> dict | None:
    """Yere yürüme mesafesindeki en hızlı DC istasyon."""
    yakin = [s for s in istasyonlar
             if s.get("max_dc_kw", 0) > 0 and abs(s["lat"] - yer["lat"]) < 0.01
             and haversine((yer["lat"], yer["lon"]), (s["lat"], s["lon"])) <= en_uzak_km]
    return max(yakin, key=lambda s: s["max_dc_kw"], default=None)


def _yakin_benzinlik(yer: dict, istasyonlar: list) -> dict | None:
    """Yere yürüme mesafesindeki en yakın akaryakıt istasyonu."""
    yakin = [(haversine((yer["lat"], yer["lon"]), (s["lat"], s["lon"])), s) for s in istasyonlar
             if abs(s["lat"] - yer["lat"]) < 0.01 and abs(s["lon"] - yer["lon"]) < 0.015]
    return min(((d, s) for d, s in yakin if d <= SARJ_YAKIN_KM), key=lambda x: x[0], default=(0, None))[1]


OTOGAZ_AYNI_NOKTA_KM = 0.075  # VARSAYIM: bundan uzaktaki komşu ya da karşı yöndeki istasyon olabilir
OTOGAZ_SOZCUKLERI = ("otogaz", "lpg", "autogas", "aygaz", "mogaz", "lipetgaz", "po/gaz", "ipragaz")


def otogaz_dogrula(istasyon: dict) -> bool:
    """Google Maps'te o noktadaki istasyonun adında otogaz geçiyor mu? Tek istek.

    Cevap alınamazsa False: "doğrulanmadı" etiketi kalır."""
    try:
        yerler = google_api.yakindaki_otogaz(istasyon["lat"], istasyon["lon"])
    except ServisYok:
        return False
    nokta = (istasyon["lat"], istasyon["lon"])
    return any(k in fiyat._sade(ad) for ad, lat, lon in yerler if haversine(nokta, (lat, lon)) <= OTOGAZ_AYNI_NOKTA_KM
               for k in OTOGAZ_SOZCUKLERI)


def _yerlestir(yerler: list, parca: list, en_uzak_km: float):
    """(yer, ileri km, rotaya uzaklık) — uzak olanlar elenir."""
    toplamlar = cumulative_km(parca)
    for y in yerler:
        uzaklik, km = point_to_route((y["lat"], y["lon"]), parca, toplamlar)
        # Parçanın tam ucuna düşen yer geride (ya da ötede) kalmış olabilir.
        if uzaklik <= en_uzak_km:
            yield y, km, uzaklik


def yemek(noktalar, surus_dk, konum_km, sarj_da: bool, istasyonlar: list, fiyatlar: dict,
          gece: bool = False, yakit: tuple | None = None) -> list[dict]:
    """Gece: 24 saat açık olabilecek tesisler aranır; açık oldukları doğrulanmaz (yer açılınca /yer)."""
    parca, _ = kesit(noktalar, surus_dk, konum_km, YEMEK_DK)
    cizgi = cizgi_yap(parca)
    if gece:
        yerler = [y for tur, google_turu, sorgu in TUVALET_TURLERI if tur in GECE_TURLERI
                  for y in google_api.rota_boyunca_ara(sorgu, cizgi, tur=google_turu)]
        yerler = list({y["placeId"]: y for y in yerler}.values())
    else:
        yerler = google_api.rota_boyunca_ara("restoran", cizgi, tur="restaurant", yalniz_acik=True)
    sonuc = []
    for y, km, uzaklik in _yerlestir(yerler, parca, YEMEK_EN_UZAK_KM):
        benzinlik = _yakin_benzinlik(y, yakit[0]) if yakit else None
        istasyon = None if yakit else _yakin_dc(y, istasyonlar, SARJ_YAKIN_KM)
        if sarj_da and istasyon is None and benzinlik is None:
            continue
        dk = sapma_dk(uzaklik)
        oneri = {"id": y["placeId"], "ad": y["ad"], "tur": y["tur"] or ("Tesis" if gece else "Restoran"), "ileriKm": round(km),
                 "sapma": f"~+{dk} dk" if dk else "rota üstünde", "konum": {"lat": y["lat"], "lon": y["lon"]}}
        if benzinlik:
            oneri["yakit"] = {"marka": benzinlik.get("brand"),
                              **({"lpg": "dogrulanmadi"} if yakit[2] == "lpg" and benzinlik.get("lpg") is not True else {}),
                              **yakit_fiyat.bul(yakit[1], benzinlik.get("city"), benzinlik.get("brand"), yakit[2])}
        elif sarj_da:
            oneri["sarj"] = {"kw": round(istasyon["max_dc_kw"]), **fiyat.bul(fiyatlar, istasyon.get("brand"))}
        sonuc.append(oneri)
    # Google'ın alaka sırasındaki ilk 5; en yakın 5'i almak hepsini çıkışın dibine yığıyor.
    return sorted(sonuc[:5], key=lambda o: o["ileriKm"])


def tuvalet(noktalar, surus_dk, konum_km, istasyonlar: list) -> list[dict]:
    parca, km_dk = kesit(noktalar, surus_dk, konum_km, TUVALET_DK)
    cizgi = cizgi_yap(parca)
    sonuc, gorulen = [], set()
    for tur, google_turu, sorgu in TUVALET_TURLERI:
        yerler = google_api.rota_boyunca_ara(sorgu, cizgi, tur=google_turu)
        adaylar = []
        for y, km, uzaklik in _yerlestir(yerler, parca, TUVALET_EN_UZAK_KM):
            if y["placeId"] in gorulen:
                continue
            gorulen.add(y["placeId"])
            sapma = sapma_dk(uzaklik)
            yer = {"id": y["placeId"], "ad": y["ad"], "tur": tur,
                   "dakika": round(km / km_dk + sapma / 2),
                   "sapma": f"~+{sapma} dk sapma" if sapma else "rota üstünde",
                   "konum": {"lat": y["lat"], "lon": y["lon"]}}
            istasyon = _yakin_dc(y, istasyonlar, TUVALET_SARJ_KM)
            if istasyon:
                yer["sarjKw"] = round(istasyon["max_dc_kw"])
            adaylar.append((sapma, yer["dakika"], yer))
        # Her türden en az sapmalı olanlar.
        sonuc += [a[2] for a in sorted(adaylar, key=lambda a: a[:2])[:TUR_BASINA]]
    return sorted(sonuc, key=lambda y: y["dakika"])


GEZI_ARALIGI = (0.35, 0.65)  # rotanın ortasındaki parça
GEZI_EN_UZAK_KM = 8.0        # kuş uçuşu ön eleme
GEZI_SAPMA_SINIR_DK = 20
# VARSAYIM: yer türüne göre gezi süresi (dk). Sırayla bakılır: ilk uyan geçerli.
GEZI_SURELERI = [
    (60, {"museum", "art_gallery"}),
    (40, {"historical_landmark", "historical_place", "monument", "cultural_landmark"}),
    (20, {"park", "national_park", "state_park", "garden", "botanical_garden", "beach", "scenic_spot",
          "lake", "nature_preserve", "mountain_peak", "river", "woods", "island", "natural_feature"}),
    (40, {"tourist_attraction"}),  # başka türü bilinmeyen turistik yer: tarihi yer say
]


def gezi(noktalar: list, servis_listesi: list) -> dict | None:
    """Rotanın ortasına en yakın, gerçek sapması sınırı geçmeyen görülecek yer; yoksa None.

    Google'a bir arama, sapma için bir rota isteği. Anahtar ya da kota yoksa ServisYok."""
    toplamlar = cumulative_km(noktalar)
    toplam = toplamlar[-1]
    parca = [n for n, km in zip(noktalar, toplamlar) if GEZI_ARALIGI[0] * toplam <= km <= GEZI_ARALIGI[1] * toplam]
    if len(parca) < 2:
        return None
    adaylar = []
    for y in google_api.gezilecek_ara(cizgi_yap(parca)):
        sure = next((dk for dk, turler in GEZI_SURELERI if turler & set(y["turler"])), None)
        uzaklik, km = point_to_route((y["lat"], y["lon"]), noktalar, toplamlar)
        if sure and uzaklik <= GEZI_EN_UZAK_KM and GEZI_ARALIGI[0] * toplam <= km <= GEZI_ARALIGI[1] * toplam:
            adaylar.append(y | {"id": y["placeId"], "route_km": km, "geziDk": sure})
    adaylar.sort(key=lambda a: abs(a["route_km"] - toplam / 2))
    olculen = sapma.tek_istekte(servis_listesi, noktalar, adaylar) if adaylar else {}
    for a in adaylar:
        if a["id"] in olculen and olculen[a["id"]][0] <= GEZI_SAPMA_SINIR_DK:
            dk, ek_km = olculen[a["id"]]
            return a | {"sapmaDk": dk, "ek_km": ek_km}
    return None
