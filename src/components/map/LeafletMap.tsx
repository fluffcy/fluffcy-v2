"use client";

// Loaded only in the browser (see ./Map.tsx) — Leaflet needs `window`.
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { CYPRUS } from "@/lib/listings";

const pin = L.divIcon({
  className: "",
  html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#1B3A4B;transform:rotate(-45deg);border:3px solid #7EC8A0;box-shadow:0 2px 6px rgba(0,0,0,.3)"></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

const cyprusBounds = L.latLngBounds([CYPRUS.minLat, CYPRUS.minLng], [CYPRUS.maxLat, CYPRUS.maxLng]);

function Recenter({ lat, lng, zoom }: { lat: number; lng: number; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], Math.max(map.getZoom(), zoom));
  }, [lat, lng, zoom, map]);
  return null;
}

function ClickToMove({ onMove }: { onMove: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onMove(e.latlng.lat, e.latlng.lng) });
  return null;
}

export type LeafletMapProps = {
  lat?: number | null;
  lng?: number | null;
  /** Editable pin (listing editor) */
  onMove?: (lat: number, lng: number) => void;
  /** Show an approximate circle instead of a pin (public page) */
  approximate?: boolean;
  height?: number;
};

export default function LeafletMap({ lat, lng, onMove, approximate, height = 320 }: LeafletMapProps) {
  const has = lat != null && lng != null;
  const center: [number, number] = has ? [lat!, lng!] : CYPRUS.center;
  return (
    <MapContainer
      center={center}
      zoom={has ? 13 : 8}
      maxBounds={cyprusBounds.pad(0.2)}
      minZoom={8}
      scrollWheelZoom={false}
      style={{ height, width: "100%", borderRadius: 16, zIndex: 0 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {has && approximate && (
        <Circle center={[lat!, lng!]} radius={700} pathOptions={{ color: "#1B3A4B", fillColor: "#7EC8A0", fillOpacity: 0.35 }} />
      )}
      {has && !approximate && (
        <Marker
          position={[lat!, lng!]}
          icon={pin}
          draggable={!!onMove}
          eventHandlers={{
            dragend: (e) => {
              const p = (e.target as L.Marker).getLatLng();
              onMove?.(p.lat, p.lng);
            },
          }}
        />
      )}
      {has && <Recenter lat={lat!} lng={lng!} zoom={13} />}
      {onMove && <ClickToMove onMove={onMove} />}
    </MapContainer>
  );
}
