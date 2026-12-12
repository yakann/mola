"""Elle düzenlenen fiyat tablosu: data/fiyatlar.json. EPDK fiyat vermiyor.

Fiyat yalnızca sayı ve son doğrulama tarihi birlikte girilmişse kullanılır.
Tabloyu denetlemek için (server/ klasöründe): python fiyat.py
"""

import json
import os
from datetime import date

FIYAT_YOLU = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "fiyatlar.json")
ESKI_GUN = 60  # bundan eski doğrulama için uyarı; fiyat yine gösterilir


def _sade(marka) -> str:
    return str(marka or "").replace("İ", "i").replace("I", "i").replace("ı", "i").casefold().strip()


def tablo() -> dict:
    """marka -> kayıt. Dosya yoksa ya da bozuksa boş: arayüz yer tutucu gösterir."""
    try:
        with open(FIYAT_YOLU, encoding="utf-8") as f:
            return {_sade(o["marka"]): o for o in json.load(f)["operatorler"]}
    except (OSError, ValueError, KeyError, TypeError) as e:
        print(f"Fiyat tablosu okunamadı: {type(e).__name__}")
        return {}


def bul(fiyatlar: dict, marka, alan: str = "dcTlKwh") -> dict:
    """{"fiyatTlKwh", "fiyatTarihi"}; bilinmiyorsa fiyat None."""
    kayit = fiyatlar.get(_sade(marka)) or {}
    fiyat, tarih = kayit.get(alan), kayit.get("sonDogrulama")
    try:
        date.fromisoformat(tarih)
    except (TypeError, ValueError):
        tarih = None
    if tarih and isinstance(fiyat, (int, float)) and fiyat > 0:
        return {"fiyatTlKwh": fiyat, "fiyatTarihi": tarih}
    return {"fiyatTlKwh": None}


def durum(fiyatlar: dict, adaylar: list, ac: bool = False) -> dict:
    """Rota boyunca kaç istasyonun fiyatı biliniyor. Tablodaki planlama fiyatı DC: AC'de bilinen yok."""
    bilinen = 0 if ac else sum(bul(fiyatlar, s.get("brand"))["fiyatTlKwh"] is not None for s in adaylar)
    return {"tabloBos": not any(bul(fiyatlar, m)["fiyatTlKwh"] for m in fiyatlar),
            "toplam": len(adaylar), "bilinen": bilinen}


def denetle(kayitlar: list, bugun: date) -> tuple[list[str], list[str]]:
    """(hatalar, uyarılar). Her satırda fiyat ve tarih ya birlikte dolu ya birlikte boş olmalı."""
    hatalar, uyarilar = [], []
    for k in kayitlar:
        ad = k.get("marka") or "[markasız satır]"
        fiyatlar = [k[a] for a in ("acTlKwh", "dcTlKwh") if k.get(a) is not None]
        tarih = k.get("sonDogrulama")
        if any(isinstance(f, bool) or not isinstance(f, (int, float)) or f <= 0 for f in fiyatlar):
            hatalar.append(f"{ad}: fiyat sıfırdan büyük bir sayı olmalı (nokta ile).")
        if bool(fiyatlar) != bool(tarih):
            hatalar.append(f"{ad}: fiyat ve sonDogrulama birlikte yazılmalı.")
        if not tarih:
            continue
        try:
            yas = (bugun - date.fromisoformat(tarih)).days
        except (TypeError, ValueError):
            hatalar.append(f"{ad}: sonDogrulama YYYY-AA-GG biçiminde olmalı.")
            continue
        if yas < 0:
            hatalar.append(f"{ad}: sonDogrulama ileri bir tarih.")
        elif yas > ESKI_GUN:
            uyarilar.append(f"{ad}: fiyat {yas} gün önce doğrulandı; yeniden bak.")
    return hatalar, uyarilar


if __name__ == "__main__":
    with open(FIYAT_YOLU, encoding="utf-8") as f:
        hatalar, uyarilar = denetle(json.load(f)["operatorler"], date.today())
    for satir in [f"HATA  {h}" for h in hatalar] + [f"UYARI {u}" for u in uyarilar]:
        print(satir)
    print(f"{len(hatalar)} hata, {len(uyarilar)} uyarı")
    raise SystemExit(1 if hatalar else 0)
