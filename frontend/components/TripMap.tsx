"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, LayerGroup, LatLngTuple } from "leaflet";
import type { Place, Driver } from "@/lib/api";
export default function TripMap({
  pickup,
  dropoff,
  viaLat,
  viaLng,
  drawRoute,
  showStops,
  drivers,
  onPick,
}: {
  pickup: Place;
  dropoff: Place;
  viaLat?: number | null;
  viaLng?: number | null;
  drawRoute: boolean;
  showStops: boolean;
  drivers: Driver[];
  onPick?: (lat: number, lng: number) => void;
}) {
  const [mapReady, setMapReady] = useState(false);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const bounds = useRef<LatLngTuple[]>([]);
  bounds.current = showStops ? [[pickup.lat, pickup.lng], [dropoff.lat, dropoff.lng]]
    : drivers.map(d => [d.lat, d.lng]);
  const div = useRef<HTMLDivElement>(null),
    map = useRef<LeafletMap | null>(null),
    layer = useRef<LayerGroup | null>(null),
    pick = useRef(onPick),
    lastBounds = useRef("");
  pick.current = onPick;
  useEffect(() => {
    let alive = true;
    import("leaflet").then((L) => {
      if (!alive || !div.current) return;
      map.current = L.map(div.current, { zoomControl: false, zoomAnimation: false }).setView(
        [10.778, 106.701],
        14,
      );
      L.control.zoom({ position: "bottomright" }).addTo(map.current);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      })
        .on("tileerror", () => alive && setTilesUnavailable(true))
        .on("tileload", () => alive && setTilesUnavailable(false))
        .addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
      map.current.on("click", (e) =>
        pick.current?.(e.latlng.lat, e.latlng.lng),
      );
      map.current.on("resize", () => {
        if (bounds.current.length) map.current?.fitBounds(bounds.current,
          { animate: false, padding: [45, 45], maxZoom: 15 });
      });
      map.current.invalidateSize();
      setMapReady(true);
    });
    return () => {
      alive = false;
      map.current?.stop();
      map.current?.remove();
      map.current = null;
      layer.current = null;
    };
  }, []);
  useEffect(() => {
    let stopped = false;
    const render = async () => {
      const L = await import("leaflet");
      if (stopped || !map.current || !layer.current) return;
      layer.current.clearLayers();
      const marker = (p: Place, label: string, color: string) => {
        const tooltip = document.createElement("span");
        tooltip.textContent = p.label;
        return L.marker([p.lat, p.lng], {
          icon: L.divIcon({
            className: "map-pin-shell",
            html: `<span class="map-pin" style="background:${color}">${label}</span>`,
            iconSize: [30, 38],
            iconAnchor: [15, 35],
          }),
        })
          .bindTooltip(tooltip)
          .addTo(layer.current!);
      };
      if (showStops) {
        marker(pickup, "A", "#0d9488");
        marker(dropoff, "B", "#172a3a");
      }
      if (drawRoute) {
        const line: [number, number][] = [[pickup.lat, pickup.lng]];
        if (viaLat != null && viaLng != null) line.push([viaLat, viaLng]);
        line.push([dropoff.lat, dropoff.lng]);
        L.polyline(line, { color: "#0d9488", weight: 4, dashArray: "8 8", opacity: 0.8 })
          .addTo(layer.current);
      }
      for (const d of drivers) {
        const el = document.createElement("span");
        el.textContent = d.name + " · " + d.plate;
        L.marker([d.lat, d.lng], {
          icon: L.divIcon({
            className: "car-pin-shell",
            html: '<span class="car-pin">🚘</span>',
            iconSize: [34, 34],
            iconAnchor: [17, 17],
          }),
        })
          .bindTooltip(el)
          .addTo(layer.current);
      }
      const key = bounds.current.join("|");
      if (bounds.current.length && lastBounds.current !== key) {
        map.current.fitBounds(bounds.current, { animate: false, padding: [65, 65], maxZoom: 15 });
        lastBounds.current = key;
      }
    };
    if (mapReady) void render();
    return () => {
      stopped = true;
    };
  }, [pickup, dropoff, viaLat, viaLng, drawRoute, showStops, drivers, mapReady]);
  return (
    <div className="trip-map-wrap">
      <div
        ref={div}
        className="trip-map"
        aria-label="Bản đồ điểm đón, điểm đến và vị trí tài xế"
      />
      {tilesUnavailable && (
        <p className="map-network-note" role="status">
          Chưa tải được nền bản đồ. Hãy kiểm tra kết nối Internet.
        </p>
      )}
    </div>
  );
}
