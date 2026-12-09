"""Bir rota boyunca, rotaya belli mesafede olan şarj istasyonlarını bulur
ve yol üzerindeki sırasına göre listeler.

Kullanım:
    python3 corridor.py --from 41.0082,28.9784 --to 39.9334,32.8597 --max-km 3 --dc --min-kw 50

Rota, OSRM'nin herkese açık demo sunucusundan alınır (hafif kullanım için).
Çevrimdışı denemek için --route-file ile [[lat, lon], ...] içeren bir JSON verilebilir.
"""

import argparse
import json
import math
import os
import urllib.request

OSRM_URL = "https://router.project-osrm.org/route/v1/driving/{lon1},{lat1};{lon2},{lat2}?overview=full&geometries=geojson"
STATIONS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "stations.json")
EARTH_KM = 6371.0


def haversine(a, b):
    lat1, lon1, lat2, lon2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_KM * math.asin(math.sqrt(h))


def _project(p, origin):
    """Küçük mesafeler için yerel düzlem (km)."""
    x = math.radians(p[1] - origin[1]) * EARTH_KM * math.cos(math.radians(origin[0]))
    y = math.radians(p[0] - origin[0]) * EARTH_KM
    return x, y


def point_to_route(point, route, cum_km):
    """Noktanın rotaya en kısa uzaklığı (km) ve o noktanın yoldaki km'si."""
    best = (float("inf"), 0.0)
    for i in range(len(route) - 1):
        a, b = route[i], route[i + 1]
        bx, by = _project(b, a)
        px, py = _project(point, a)
        seg2 = bx * bx + by * by
        t = 0.0 if seg2 == 0 else max(0.0, min(1.0, (px * bx + py * by) / seg2))
        d = math.hypot(px - t * bx, py - t * by)
        if d < best[0]:
            best = (d, cum_km[i] + t * math.sqrt(seg2))
    return best


def cumulative_km(route):
    cum = [0.0]
    for i in range(1, len(route)):
        cum.append(cum[-1] + haversine(route[i - 1], route[i]))
    return cum


def fetch_route(start, end):
    """(noktalar, molasız sürüş süresi sn) döndürür."""
    url = OSRM_URL.format(lat1=start[0], lon1=start[1], lat2=end[0], lon2=end[1])
    req = urllib.request.Request(url, headers={"User-Agent": "ev-yol-asistani/0.1"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    yol = data["routes"][0]
    return [[c[1], c[0]] for c in yol["geometry"]["coordinates"]], yol["duration"]  # [lon, lat]


def simplify(route, step_km=0.5):
    """Hesabı hızlandırmak için noktaları seyreltir (~her 500 m'de bir)."""
    out = [route[0]]
    for p in route[1:]:
        if haversine(out[-1], p) >= step_km:
            out.append(p)
    if out[-1] != route[-1]:
        out.append(route[-1])
    return out


def stations_along(route, stations, max_km=3.0, dc_only=False, min_kw=0.0):
    route = simplify(route)
    cum = cumulative_km(route)
    lats = [p[0] for p in route]
    lons = [p[1] for p in route]
    pad = max_km / 111.0 + 0.05
    box = (min(lats) - pad, max(lats) + pad, min(lons) - pad * 1.4, max(lons) + pad * 1.4)

    hits = []
    for st in stations:
        if not (box[0] <= st["lat"] <= box[1] and box[2] <= st["lon"] <= box[3]):
            continue  # hızlı ön eleme
        if dc_only and st.get("max_dc_kw", 0) <= 0:
            continue
        if min_kw and st.get("max_dc_kw", 0) < min_kw:
            continue
        dist, at_km = point_to_route((st["lat"], st["lon"]), route, cum)
        if dist <= max_km:
            hits.append({**st, "detour_km": round(dist, 2), "route_km": round(at_km, 1)})
    hits.sort(key=lambda h: h["route_km"])
    return hits, cum[-1]


def _latlon(s):
    lat, lon = (float(x) for x in s.split(","))
    return lat, lon


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="start", type=_latlon)
    ap.add_argument("--to", dest="end", type=_latlon)
    ap.add_argument("--route-file")
    ap.add_argument("--stations", default=STATIONS_PATH)
    ap.add_argument("--max-km", type=float, default=3.0, help="rotadan en fazla sapma (km, kuş uçuşu)")
    ap.add_argument("--dc", action="store_true", help="yalnızca DC hızlı şarj")
    ap.add_argument("--min-kw", type=float, default=0.0)
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    if args.route_file:
        with open(args.route_file, encoding="utf-8") as f:
            route = json.load(f)
    elif args.start and args.end:
        route, _ = fetch_route(args.start, args.end)
    else:
        ap.error("--from/--to ya da --route-file gerekli")

    with open(args.stations, encoding="utf-8") as f:
        stations = json.load(f)["stations"]

    hits, total = stations_along(route, stations, args.max_km, args.dc, args.min_kw)
    if args.json:
        print(json.dumps({"route_km": round(total, 1), "stations": hits}, ensure_ascii=False, indent=2))
        return
    print(f"Rota: {total:.0f} km, koridorda {len(hits)} istasyon\n")
    for h in hits:
        print(f"{h['route_km']:7.1f} km  | {h['max_dc_kw'] or '-':>5} kW DC | sapma {h['detour_km']:.1f} km | "
              f"{h.get('brand') or '?'} - {h.get('name') or '?'} ({h.get('city') or ''})")


if __name__ == "__main__":
    main()
