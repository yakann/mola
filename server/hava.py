"""Rota üzerindeki sıcaklık: Google Weather API, saatlik tahmin.

Fiyat (10 Aralık 2026'da doğrulandı): "Weather Usage Essentials", ayda 10.000 istek
ücretsiz. Türkiye kapsamda. Gösterildiği yerde kaynak yazılır. Yanıt diske yazılmaz;
bir saat bellekte durur.
"""

import math
import os
import urllib.parse
from datetime import datetime, timezone

from ortak import ServisYok, bellekten, istek, kotadan_al

URL = "https://weather.googleapis.com/v1/forecast/hours:lookup"
AYLIK_SINIR = 9000   # ücretsiz 10.000'in altında
EN_COK_SAAT = 240    # API'nin tahmin ufku
SAYFA = 24
NOKTA_ORANLARI = (0, 0.5, 1)  # çıkış, yolun ortası, varış


def _tahmin(lat: float, lon: float, saat_sayisi: int) -> dict:
    """{UTC saat başı: °C}."""
    anahtar = os.environ.get("GOOGLE_SERVER_KEY")
    if not anahtar:
        raise ServisYok

    def sor():
        saatler, sayfa = {}, None
        while True:
            kotadan_al("hava", int(os.environ.get("HAVA_AYLIK_SINIR", AYLIK_SINIR)), "%Y-%m")
            q = {"location.latitude": lat, "location.longitude": lon, "hours": saat_sayisi, "pageSize": SAYFA}
            if sayfa:
                q["pageToken"] = sayfa
            yanit = istek(f"{URL}?{urllib.parse.urlencode(q)}", None, {"X-Goog-Api-Key": anahtar})
            for s in yanit.get("forecastHours", []):
                try:
                    an = datetime.fromisoformat(s["interval"]["startTime"].replace("Z", "+00:00"))
                    saatler[an] = float(s["temperature"]["degrees"])
                except (KeyError, ValueError):
                    pass
            sayfa = yanit.get("nextPageToken")
            if not sayfa:
                return saatler

    # Sayfa sayısı aynı olan istekler aynı cevabı kullanır.
    return bellekten(("hava", lat, lon, saat_sayisi), 3600, sor)


def rota_sicakligi(noktalar: list, cikis: datetime, surus_dk: float):
    """Yolun üç noktasında, oradan geçilecek saatteki en düşük sıcaklık. Bilinmiyorsa None."""
    simdi = datetime.now(timezone.utc)
    bulunan = []
    for oran in NOKTA_ORANLARI:
        an = datetime.fromtimestamp(cikis.timestamp() + oran * surus_dk * 60, timezone.utc)
        ileri = max((an - simdi).total_seconds() / 3600, 0)
        if ileri > EN_COK_SAAT - 2:
            continue
        lat, lon = noktalar[round(oran * (len(noktalar) - 1))]
        try:
            tahmin = _tahmin(round(lat, 1), round(lon, 1), math.ceil((ileri + 2) / SAYFA) * SAYFA)
        except ServisYok:
            continue
        saat = max(an, simdi).replace(minute=0, second=0, microsecond=0)
        if saat in tahmin:
            bulunan.append(tahmin[saat])
    return min(bulunan, default=None)
