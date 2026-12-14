"""Benzin, dizel, LPG ve hibrit araç için yakıt molaları; bütün araçlar için dinlenme molası.

Depo yüzdesiyle hesaplanır. Sayıların çoğu varsayım: NOTLAR.md.
"""

import math
from typing import Literal, Optional

from pydantic import BaseModel, Field

PAY_YUZDE = 20            # depo bunun altına inmeden yakıt molası
YEDEK_PAY_YUZDE = 15      # yedek istasyona bu payla yetişilmeli
DOLUM_DK = 10             # VARSAYIM: molada depo doldurulur, 10 dk
BENZIN_DOLULUK = 0.5      # VARSAYIM: LPG araçta benzin deposu (girildiyse) yarı dolu
TERCIH_PENCERESI_KM = 60  # menzilin son bu kadarındaki istasyonlar öncelikli
EN_UZUN_SURUS_DK = 135    # bundan uzun molasız sürüşe dinlenme molası eklenir
DINLENME_DK = 15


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


def uygun(istasyonlar: list, yakit_tipi: str) -> list:
    """LPG araca yalnızca otogazı bilinen istasyonlar (bilinmeyen sayılmaz)."""
    return [s for s in istasyonlar if yakit_tipi != "lpg" or s.get("lpg") is True]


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
        erisilen = [s for s in adaylar if s["route_km"] > konum + 1 and yol(s) <= menzil]
        if not erisilen:
            # LPG yetmiyorsa benzinle devam edilebilir; plan yine LPG istasyonlarına göre kurulur.
            ilerideki = [s for s in adaylar if s["route_km"] > konum + 1 and yol(s) <= menzil + benzin_km]
            if benzin_km and ilerideki:
                uyari = benzine_gec(konum + menzil)
                erisilen = [min(ilerideki, key=lambda s: s["route_km"])]
            elif benzin_km and kalan <= menzil + benzin_km:
                return sonuc, max(math.floor(yuzde - kalan / kpy), 0), benzine_gec(konum + menzil)
            else:
                raise Yetmiyor(konum, konum + menzil, not sonuc)

        def yedekler(secilen):
            sinir = max(yuzde - YEDEK_PAY_YUZDE, 0) * kpy
            return [s for s in adaylar if s["id"] != secilen["id"] and s["route_km"] > konum + 1 and yol(s) <= sinir]

        pencere = [s for s in erisilen if s["route_km"] >= konum + menzil - TERCIH_PENCERESI_KM] or erisilen
        pencere = [s for s in pencere if yedekler(s)] or pencere  # yedeği olan öne

        def oncelik(s):
            f = fiyat_al(s) if fiyat_al else None
            return (math.inf if f is None else f, round(s.get("detour_km", 0)), -s["route_km"])

        s = min(pencere, key=oncelik)
        aday_yedek = yedekler(s)
        sonuc.append({"istasyon": s, "varis": max(math.floor(yuzde - yol(s) / kpy), 0),
                      "yedek": min(aday_yedek, key=lambda y: abs(y["route_km"] - s["route_km"]), default=None)})
        # Sapmanın yarısı dolumdan sonra, rotaya dönerken harcanır.
        konum, yuzde = s["route_km"], 100 - s.get("ek_km", 0) / 2 / kpy


def kaba_sayi(toplam_km: float, arac: YakitAraci, cikis_yuzde: float) -> int:
    """İstasyonlara bakmadan: kaç yakıt molası gerekir."""
    kpy = km_per_yuzde(arac)
    kalan = toplam_km - max(cikis_yuzde - PAY_YUZDE, 0) * kpy
    return max(0, math.ceil(kalan / ((100 - PAY_YUZDE) * kpy)))


def dinlenme_ekle(duraklar: list, toplam_km: float, surus_dk: float) -> list:
    """Molasız sürüşü EN_UZUN_SURUS_DK'yı geçen aralıklara eşit aralıklı dinlenme molası koyar."""
    if toplam_km <= 0:
        return duraklar
    noktalar = [0.0] + sorted(d["yolKm"] for d in duraklar) + [toplam_km]
    yeni = []
    for bas, son in zip(noktalar, noktalar[1:]):
        parca = math.ceil(surus_dk * (son - bas) / toplam_km / EN_UZUN_SURUS_DK)
        for i in range(1, parca):
            yeni.append({"id": f"dinlenme-{len(yeni) + 1}", "tur": "dinlenme", "ad": "Dinlenme tesisi molası",
                         "yolKm": round(bas + (son - bas) * i / parca), "dinlenme": {"dakika": DINLENME_DK}})
    return sorted(duraklar + yeni, key=lambda d: d["yolKm"])
