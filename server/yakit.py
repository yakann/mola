"""Benzin, dizel, LPG ve hibrit araç için yakıt molaları; bütün araçlar için dinlenme molası.

Depo yüzdesiyle hesaplanır. Sayıların çoğu varsayım: NOTLAR.md.
"""

import math
from typing import Literal, Optional

from pydantic import BaseModel, Field

import sapma
import yol_ustu
from fiyat import _sade

PAY_YUZDE = 20            # depo bunun altına inmeden yakıt molası
YEDEK_PAY_YUZDE = 15      # yedek istasyona bu payla yetişilmeli
DOLUM_DK = 10             # VARSAYIM: molada depo doldurulur, 10 dk
BENZIN_DOLULUK = 0.5      # VARSAYIM: LPG araçta benzin deposu (girildiyse) yarı dolu
TERCIH_PENCERESI_KM = 60  # menzilin son bu kadarındaki istasyonlar öncelikli
EN_UZUN_SURUS_DK = 135    # bundan uzun molasız sürüşe dinlenme molası eklenir
DINLENME_DK = 15
DINLENME_PENCERE_KM = 25  # tesis, hedef km'nin bu kadar önünde ya da sonrasında aranır
DINLENME_SAPMA_SINIR_DK = 6  # karşı şeritteki tesis bundan çok uzun sapar; batarya hesabına da girmez
DINLENME_ADAY = 3         # sapması ölçülecek en yakın aday sayısı
# Etiketsiz istasyonda "LPG muhtemelen var" demek için: otogaz sattığı kendi sitesinde
# (Opet ve Sunpet: Aygaz'ın sitesinde) ya da EPDK'da otogaz pazarlayan LPG dağıtıcı lisansı olan (19 Aralık 2026:
# Shell & Turcas, Aytemiz, Likitgaz/Milangaz, Termopet; Total: Aygaz lisansında Totalgaz markası) markalar.
# Kaynaklar NOTLAR.md.
OTOGAZ_MARKALARI = ("aygaz", "mogaz", "lipetgaz", "ipragaz", "opet", "sunpet", "petrol ofisi",
                    "türkiye petrolleri", "lukoil", "shell", "aytemiz", "milangaz", "total", "termo")
TESIS_ADI = {"services": "Dinlenme tesisi", "rest_area": "Dinlenme alanı", "istasyon": "Akaryakıt istasyonu"}


class YakitAraci(BaseModel):
    """Elektrik dışı araç. Depo ve tüketim kullanıcıdan gelir; varsayılanı yoktur."""
    yakitTipi: Literal["benzin", "dizel", "lpg", "hibrit"]
    depoL: float = Field(ge=10, le=200)         # LPG araçta LPG deposu
    tuketimL100: float = Field(ge=2, le=40)
    benzinDepoL: Optional[float] = Field(default=None, ge=10, le=200)  # yalnızca LPG araç


class Yetmiyor(Exception):
    """bas. ve son. km arasında yetişilebilecek istasyon yok."""

    def __init__(self, bas: float, son: float, ilk: bool):
        self.bas, self.son, self.ilk = round(bas), round(son), ilk
        super().__init__(self.bas, self.son)


def muhtemel_lpg(s: dict) -> bool:
    """OSM'de LPG etiketi yok ama markası otogaz satıyor. "lpg": False olan aday değildir."""
    marka = _sade(s.get("brand"))
    return s.get("lpg") is None and any(m in marka for m in OTOGAZ_MARKALARI)


LPG_SIRASI = {"epdk": 0, "osm": 1, "aday": 2}  # güvenilir kaynak önce


def lpg_kaynagi(s: dict) -> str | None:
    """"epdk" (lisans kaydıyla eşleşti) | "osm" (fuel:lpg=yes) | "aday" (marka otogaz satıyor) | None.

    Veri dosyası eskiyse (alan yok) OSM etiketi ve markadan türetilir."""
    k = s.get("lpgKaynak")
    if k == "epdk" and s.get("lpg") is True:
        return k
    return "osm" if s.get("lpg") is True else "aday" if muhtemel_lpg(s) else None


def lpg_durumu(s: dict) -> str:
    """Arayüze giden değer: epdk | osm | dogrulanmadi."""
    return k if (k := lpg_kaynagi(s)) in ("epdk", "osm") else "dogrulanmadi"


def uygun(istasyonlar: list, yakit_tipi: str) -> list:
    """LPG araca otogazı kayıtlı istasyonlar ve doğrulanmamış adaylar (molalar() kayıtlıları öne alır)."""
    return [s for s in istasyonlar if yakit_tipi != "lpg" or s.get("lpg") is True or muhtemel_lpg(s)]


def _once_kayitli(liste: list, lpg_araci: bool) -> list:
    """LPG araçta, listede otogazı kayıtlı istasyon varsa yalnızca onlar."""
    return ([s for s in liste if s.get("lpg") is True] or liste) if lpg_araci else liste


def km_per_yuzde(arac: YakitAraci) -> float:
    return arac.depoL / arac.tuketimL100  # L / (L/100 km) = yüzde başına km


def molalar(adaylar: list, toplam_km: float, arac: YakitAraci, cikis_yuzde: float, fiyat_al=None,
            gezi: Optional[dict] = None) -> tuple[list[dict], int, Optional[str]]:
    """(molalar, varış yüzdesi, uyarı). Mola: {istasyon, varis (%), yedek}.

    fiyat_al verilirse ("en ucuz yakıt") penceredeki en ucuz istasyon seçilir."""
    kpy = km_per_yuzde(arac)
    benzin_km = (arac.benzinDepoL * BENZIN_DOLULUK / arac.tuketimL100 * 100
                 if arac.yakitTipi == "lpg" and arac.benzinDepoL else 0)
    ek = lambda bas, son: gezi["ek_km"] if gezi and bas < gezi["route_km"] <= son else 0
    konum, yuzde, sonuc, uyari = 0.0, cikis_yuzde, [], None
    lpg_araci = arac.yakitTipi == "lpg"

    def yol(s):
        return s["route_km"] + s.get("ek_km", 0) + ek(konum, s["route_km"]) - konum

    def benzine_gec(km):
        return (f"{round(km)}. km'den sonra LPG güvenli payın altına inebilir; benzine geçmen gerekebilir "
                "(benzin deposu en az yarı dolu sayıldı).")

    while True:
        menzil = max(yuzde - PAY_YUZDE, 0) * kpy
        kalan = toplam_km - konum + ek(konum, toplam_km)
        if kalan <= menzil:
            return sonuc, max(math.floor(yuzde - kalan / kpy), 0), uyari
        erisilen = _once_kayitli([s for s in adaylar if s["route_km"] > konum + 1 and yol(s) <= menzil], lpg_araci)
        if not erisilen:
            # LPG yetmiyorsa benzinle devam edilebilir; plan yine LPG istasyonlarına göre kurulur.
            ilerideki = [s for s in adaylar if s["route_km"] > konum + 1 and yol(s) <= menzil + benzin_km]
            if benzin_km and ilerideki:
                erisilen = [min(_once_kayitli(ilerideki, lpg_araci), key=lambda s: s["route_km"])]
            elif benzin_km and kalan <= menzil + benzin_km:
                return sonuc, max(math.floor(yuzde - kalan / kpy), 0), uyari or benzine_gec(konum + menzil)
            else:
                raise Yetmiyor(konum, konum + menzil, not sonuc)

        def yedekler(secilen, ek_menzil=0):
            sinir = max(yuzde - YEDEK_PAY_YUZDE, 0) * kpy + ek_menzil
            # LPG araçta yedek yalnızca otogazı kayıtlı istasyon olur.
            return [s for s in adaylar if s["id"] != secilen["id"] and s["route_km"] > konum + 1 and yol(s) <= sinir
                    and (not lpg_araci or s.get("lpg") is True)]

        pencere = [s for s in erisilen if s["route_km"] >= konum + menzil - TERCIH_PENCERESI_KM] or erisilen
        pencere = [s for s in pencere if yedekler(s)] or pencere  # yedeği olan öne

        def oncelik(s):
            f = fiyat_al(s) if fiyat_al else None
            kaynak = LPG_SIRASI.get(lpg_kaynagi(s), 3) if lpg_araci else 0
            return (math.inf if f is None else f, kaynak, round(s.get("detour_km", 0)), -s["route_km"])

        s = min(pencere, key=oncelik)
        aday_yedek = yedekler(s)
        # LPG payıyla yetişilen yedek yoksa benzin deposuyla yetişilen daha uzaktaki gösterilir.
        benzinle = not aday_yedek and bool(benzin_km)
        if benzinle:
            aday_yedek = yedekler(s, benzin_km)
        sonuc.append({"istasyon": s, "varis": max(math.floor(yuzde - yol(s) / kpy), 0),
                      "yedek": min(aday_yedek, key=lambda y: abs(y["route_km"] - s["route_km"]), default=None),
                      "yedek_benzinle": benzinle and bool(aday_yedek)})
        # Benzin yedeği yolda dolmaz: LPG payını aşan km ondan düşülür. Uyarı ilk geçişi söyler.
        if benzin_km and yol(s) > menzil:
            uyari = uyari or benzine_gec(konum + menzil)
            benzin_km -= yol(s) - menzil
        # Sapmanın yarısı dolumdan sonra, rotaya dönerken harcanır.
        konum, yuzde = s["route_km"], 100 - s.get("ek_km", 0) / 2 / kpy


def kaba_sayi(toplam_km: float, arac: YakitAraci, cikis_yuzde: float) -> int:
    """İstasyonlara bakmadan: kaç yakıt molası gerekir."""
    kpy = km_per_yuzde(arac)
    kalan = toplam_km - max(cikis_yuzde - PAY_YUZDE, 0) * kpy
    return max(0, math.ceil(kalan / ((100 - PAY_YUZDE) * kpy)))


def tesis_sec(hedefler: list, tesisler: list, istasyonlar: list, olc) -> list:
    """Her hedef km için (yer, "tesis" | "istasyon") ya da None: hedefe en yakın, rota üstündeki
    tesis; yoksa akaryakıt istasyonu.

    Bütün hedeflerin adayları tek seferde ölçülür (istek sayısı mola sayısıyla artmasın).
    olc(liste) -> {id: (sapma dk, fazladan km)}; ölçülemeyen aday kuş uçuşu tahminle kalır."""
    secilen: list = [None] * len(hedefler)
    for tur, liste in (("tesis", tesisler), ("istasyon", istasyonlar)):
        adaylar = {i: sorted((s for s in liste if abs(s["route_km"] - km) <= DINLENME_PENCERE_KM),
                             key=lambda s: abs(s["route_km"] - km))[:DINLENME_ADAY]
                   for i, km in enumerate(hedefler) if not secilen[i]}
        sorulacak = list({s["id"]: s for a in adaylar.values() for s in a}.values())
        olculen: dict = {}
        for i in range(0, len(sorulacak), sapma.PARCA):
            olculen |= olc(sorulacak[i:i + sapma.PARCA])
        for i, a in adaylar.items():
            for s in a:
                if s["id"] not in olculen:
                    secilen[i] = (s, tur)
                elif olculen[s["id"]][0] <= DINLENME_SAPMA_SINIR_DK:
                    secilen[i] = (s | {"sapma_dk": olculen[s["id"]][0]}, tur)
                if secilen[i]:
                    break
    return secilen


def dinlenme_ekle(duraklar: list, toplam_km: float, surus_dk: float, yer_sec=None) -> list:
    """Molasız sürüşü EN_UZUN_SURUS_DK'yı geçen aralıklara eşit aralıklı dinlenme molası koyar.

    yer_sec(km listesi) -> tesis_sec sonucu; verilmezse mola adsız bir km noktasıdır."""
    if toplam_km <= 0:
        return duraklar
    noktalar = [0.0] + sorted(d["yolKm"] for d in duraklar) + [toplam_km]
    yeni = []
    for bas, son in zip(noktalar, noktalar[1:]):
        parca = math.ceil(surus_dk * (son - bas) / toplam_km / EN_UZUN_SURUS_DK)
        for i in range(1, parca):
            yeni.append({"id": f"dinlenme-{len(yeni) + 1}", "tur": "dinlenme", "ad": "Dinlenme tesisi molası",
                         "yolKm": round(bas + (son - bas) * i / parca), "dinlenme": {"dakika": DINLENME_DK}})
    for d, secim in zip(yeni, yer_sec([d["yolKm"] for d in yeni]) if yer_sec and yeni else []):
        if not secim:
            d["dinlenme"]["yer"] = None
            continue
        s, tur = secim
        d |= {"ad": s.get("name") or TESIS_ADI[s.get("tur") or "istasyon"], "yolKm": round(s["route_km"]),
              "konum": {"lat": s["lat"], "lon": s["lon"]},
              "sapmaDk": s["sapma_dk"] if "sapma_dk" in s else yol_ustu.sapma_dk(s["detour_km"]),
              "sapmaTahmini": "sapma_dk" not in s}
        d["dinlenme"] |= {"yer": tur, "tuvalet": s.get("toilets") == "yes"}
    return sorted(duraklar + yeni, key=lambda d: d["yolKm"])
