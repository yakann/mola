"""Elle düzenlenen fiyat tablosu: data/fiyatlar.json. EPDK fiyat vermiyor.

Fiyat yalnızca sayı ve son doğrulama tarihi birlikte girilmişse kullanılır.
"""

import json
import os
from datetime import date

FIYAT_YOLU = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "fiyatlar.json")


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
