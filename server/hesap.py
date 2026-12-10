"""Araca ve havaya bağlı hesaplar: tüketim, şarj gücü ve süresi, soket uyumu."""

import math

SOGUK_C = 10       # bu sıcaklık ve altı: soğuk tüketim
ILIK_C = 15        # bu sıcaklık ve üstü: ılık tüketim; arası doğrusal
KIS_PAYI = 1.25    # YER TUTUCU: aracın soğuk tüketimi bilinmiyorsa ılık tüketim × bu
ORTALAMA_GUC_ORANI = 0.65  # ortalama DC gücü bilinmiyorsa tepe gücün bu kadarı
EPDK_SOKET = {"CCS": "DC_CCS", "CHAdeMO": "DC_CHADEMO"}


def tuketim(arac, sicaklik_c) -> float:
    """kWh/100 km. Sıcaklık bilinmiyorsa temkinli davranılır: soğuk."""
    ilik = arac.tuketimKwh100
    soguk = max(arac.tuketimSogukKwh100 or ilik * KIS_PAYI, ilik)
    if sicaklik_c is None or sicaklik_c <= SOGUK_C:
        return soguk
    if sicaklik_c >= ILIK_C:
        return ilik
    return soguk + (ilik - soguk) * (sicaklik_c - SOGUK_C) / (ILIK_C - SOGUK_C)


def sarj_gucu(arac, istasyon_kw: float) -> float:
    """Bu istasyonda %10–80 arası beklenen ortalama güç, kW."""
    if arac.dcTablo:
        satirlar = sorted(arac.dcTablo, key=lambda s: s.istasyonKw)
        uyan = [s for s in satirlar if s.istasyonKw <= istasyon_kw]
        return min((uyan[-1] if uyan else satirlar[0]).ortKw, istasyon_kw)
    return min(arac.ortDcKw or arac.maksDcKw * ORTALAMA_GUC_ORANI, istasyon_kw)


def sarj_dk(arac, istasyon_kw: float, kwh: float) -> int:
    return math.ceil(kwh / sarj_gucu(arac, istasyon_kw) * 60)


def uygun_soketli(istasyonlar: list, soket) -> list:
    """Aracın DC soketi olan istasyonlar; güç o soketinki. Soket bilgisi olmayan kayıt elenmez."""
    if not soket:
        return istasyonlar
    sonuc = []
    for s in istasyonlar:
        dc = [p for p in s.get("sockets") or [] if p.get("current") == "DC" and p.get("type")]
        if not dc:
            sonuc.append(s)
            continue
        kw = [p.get("kw") or 0 for p in dc if p["type"] == EPDK_SOKET[soket]]
        if kw:
            sonuc.append(s | {"max_dc_kw": max(kw)})
    return sonuc
