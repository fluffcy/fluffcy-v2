"use client";

// Loaded only in the browser (see ./SearchMap.tsx) — Leaflet needs `window`.
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { CYPRUS } from "@/lib/listings";

export type MapPin = { id: string; lat: number; lng: number; label: string; title: string; href: string; area: string };

export type SearchMapProps = {
  pins: MapPin[];
  activeId?: string | null;
  /** [south, west, north, east] of the current "search this area" filter */
  bbox?: [number, number, number, number];
  labels: { searchArea: string; view: string };
  onSearchArea: (bbox: [number, number, number, number]) => void;
};

const pinIcon = (label: string, active: boolean) =>
  L.divIcon({
    className: "",
    html: `<div style="transform:translate(-50%,-100%);display:inline-block;white-space:nowrap;padding:4px 10px;border-radius:999px;font:700 13px/1.2 system-ui,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.25);${
      active ? "background:#7EC8A0;color:#1B3A4B;" : "background:#1B3A4B;color:#fff;"
    }">${label}</div>`,
    iconSize: [0, 0],
  });

function FitToPins({ pins, bbox, fittedAt }: { pins: MapPin[]; bbox?: SearchMapProps["bbox"]; fittedAt: { current: number } }) {
  const map = useMap();
  const key = bbox ? bbox.join(",") : pins.map((p) => p.id).join(",");
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (last.current === key) return;
    // Wait a frame so the container has its final size, then fit (otherwise Leaflet centres wrongly).
    // Only mark as done once it has actually run — a re-render may cancel the frame first.
    const raf = requestAnimationFrame(() => {
      last.current = key;
      fittedAt.current = Date.now();
      map.invalidateSize();
      if (bbox) map.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { animate: false });
      else if (pins.length === 1) map.setView([pins[0].lat, pins[0].lng], 13, { animate: false });
      else if (pins.length > 1)
        map.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 13, animate: false });
      else map.setView(CYPRUS.center, 8, { animate: false });
    });
    return () => cancelAnimationFrame(raf);
  }, [key, bbox, pins, map, fittedAt]);
  return null;
}

/** Reports moves made by the user (ignores the automatic zoom-to-results right after it happens). */
function MoveWatcher({ onMoved, fittedAt }: { onMoved: () => void; fittedAt: { current: number } }) {
  const userMoved = () => {
    if (Date.now() - fittedAt.current > 700) onMoved();
  };
  useMapEvents({ dragend: userMoved, zoomend: userMoved });
  return null;
}

export default function SearchMapInner({ pins, activeId, bbox, labels, onSearchArea }: SearchMapProps) {
  const [moved, setMoved] = useState(false);
  const mapRef = useRef<L.Map | null>(null);
  const fittedAt = useRef(0);

  return (
    <div className="relative h-full w-full">
      <MapContainer
        ref={mapRef}
        center={CYPRUS.center}
        zoom={8}
        minZoom={7}
        maxBounds={L.latLngBounds([CYPRUS.minLat, CYPRUS.minLng], [CYPRUS.maxLat, CYPRUS.maxLng]).pad(0.3)}
        style={{ height: "100%", width: "100%", zIndex: 0 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitToPins pins={pins} bbox={bbox} fittedAt={fittedAt} />
        <MoveWatcher onMoved={() => setMoved(true)} fittedAt={fittedAt} />
        {pins.map((p) => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={pinIcon(p.label, p.id === activeId)} zIndexOffset={p.id === activeId ? 1000 : 0}>
            <Popup>
              <div style={{ minWidth: 160 }}>
                <strong>{p.title}</strong>
                <br />
                <span style={{ color: "#5b6b73" }}>{p.area}</span>
                <br />
                <a href={p.href} style={{ color: "#1B3A4B", fontWeight: 700 }}>{labels.view} →</a>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      {moved && (
        <button
          type="button"
          onClick={() => {
            const b = mapRef.current?.getBounds();
            if (!b) return;
            setMoved(false);
            onSearchArea([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map((n) => Math.round(n * 1000) / 1000) as [number, number, number, number]);
          }}
          className="absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-full bg-white px-4 py-2 text-sm font-bold text-navy shadow-lg ring-1 ring-cream-200 hover:bg-cream"
        >
          🔍 {labels.searchArea}
        </button>
      )}
    </div>
  );
}
