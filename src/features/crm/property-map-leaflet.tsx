"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { KATHMANDU, type Coordinates } from "./property-coordinates";

const mapTilerKey = process.env.NEXT_PUBLIC_MAPTILER_KEY;
type MapLayer = "streets" | "satellite" | "openstreetmap";
type Place = { id: string; place_name: string; center: [number, number] };

const pinIcon = L.divIcon({
  className: "property-map-pin",
  html: '<svg width="40" height="48" viewBox="0 0 40 48" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path d="M20 46S3 27.8 3 19a17 17 0 1 1 34 0c0 8.8-17 27-17 27Z" fill="#2859e6" stroke="white" stroke-width="3"/><circle cx="20" cy="19" r="6" fill="white"/></svg>',
  iconSize: [40, 48],
  iconAnchor: [20, 46],
});

export default function PropertyMapLeaflet({ position, defaultCenter, onSelect, large = false }: {
  position: Coordinates | null;
  defaultCenter?: Coordinates | null;
  onSelect?: (position: Coordinates) => void;
  large?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const layersRef = useRef<Record<MapLayer, L.TileLayer> | null>(null);
  const onSelectRef = useRef(onSelect);
  const userMovedRef = useRef(false);
  const [layer, setLayer] = useState<MapLayer>(mapTilerKey ? "streets" : "openstreetmap");
  const [search, setSearch] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [searchError, setSearchError] = useState(false);
  const [initialView] = useState(() => ({ center: position ?? defaultCenter ?? KATHMANDU, zoom: position ? 16 : defaultCenter ? 15 : 13 }));

  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, {
      center: [initialView.center.latitude, initialView.center.longitude],
      zoom: initialView.zoom,
      scrollWheelZoom: large,
    });
    mapRef.current = map;
    map.on("dragstart", () => { userMovedRef.current = true; });
    const openstreetmap = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    });
    const mapTilerAttribution = '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener noreferrer">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>';
    const mapTilerOptions = { tileSize: 512, zoomOffset: -1, maxZoom: 22, attribution: mapTilerAttribution };
    const streets = L.tileLayer(`https://api.maptiler.com/maps/streets-v4/{z}/{x}/{y}.png?key=${mapTilerKey}`, mapTilerOptions);
    const satellite = L.tileLayer(`https://api.maptiler.com/maps/satellite-v4/{z}/{x}/{y}.jpg?key=${mapTilerKey}`, mapTilerOptions);
    layersRef.current = { streets, satellite, openstreetmap };
    (mapTilerKey ? streets : openstreetmap).addTo(map);
    const container = containerRef.current;
    let touchStart: { id: number; x: number; y: number } | null = null;
    let activeTouches = 0;
    let lastTouchSelection = 0;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      activeTouches += 1;
      touchStart = activeTouches === 1 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      activeTouches = Math.max(0, activeTouches - 1);
      if (!touchStart || event.pointerId !== touchStart.id) return;
      const moved = Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y);
      touchStart = null;
      const bounds = container.getBoundingClientRect();
      if (moved > 12 || activeTouches > 0 || !onSelectRef.current ||
        event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom ||
        (event.target as Element).closest(".property-map-pin, .leaflet-control")) return;
      lastTouchSelection = Date.now();
      const point = map.mouseEventToLatLng(event);
      onSelectRef.current({ latitude: point.lat, longitude: point.lng });
    };
    const handlePointerCancel = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      activeTouches = Math.max(0, activeTouches - 1);
      touchStart = null;
    };
    container.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("pointerup", handlePointerUp, true);
    document.addEventListener("pointercancel", handlePointerCancel, true);
    map.on("click", (event: L.LeafletMouseEvent) => {
      if (Date.now() - lastTouchSelection < 700) return;
      onSelectRef.current?.({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    });
    const animationFrame = requestAnimationFrame(() => map.invalidateSize());
    return () => {
      cancelAnimationFrame(animationFrame);
      container.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("pointerup", handlePointerUp, true);
      document.removeEventListener("pointercancel", handlePointerCancel, true);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      layersRef.current = null;
    };
  }, [initialView, large]);

  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;
    for (const tileLayer of Object.values(layers)) {
      if (map.hasLayer(tileLayer)) map.removeLayer(tileLayer);
    }
    layers[layer].addTo(map);
  }, [layer]);

  useEffect(() => {
    if (!mapTilerKey || !large || search.trim().length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const url = new URL(`https://api.maptiler.com/geocoding/${encodeURIComponent(search.trim())}.json`);
        url.searchParams.set("key", mapTilerKey);
        url.searchParams.set("country", "np");
        url.searchParams.set("limit", "5");
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error("Place search failed");
        const data: { features?: Place[] } = await response.json();
        setPlaces((data.features ?? []).filter((place) =>
          Array.isArray(place.center) && place.center.length === 2 &&
          place.center.every(Number.isFinite),
        ));
        setSearchError(false);
      } catch {
        if (!controller.signal.aborted) {
          setPlaces([]);
          setSearchError(true);
        }
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [large, search]);

  function choosePlace(place: Place) {
    const [longitude, latitude] = place.center;
    mapRef.current?.setView([latitude, longitude], 16);
    onSelectRef.current?.({ latitude, longitude });
    setSearch("");
    setPlaces([]);
    setSearchError(false);
  }

  useEffect(() => {
    if (!defaultCenter || position || !mapRef.current || userMovedRef.current) return;
    mapRef.current.setView([defaultCenter.latitude, defaultCenter.longitude], 15);
  }, [defaultCenter, position]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!position) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const point: L.LatLngExpression = [position.latitude, position.longitude];
    if (markerRef.current) {
      markerRef.current.setLatLng(point);
      if (onSelect) markerRef.current.dragging?.enable();
      else markerRef.current.dragging?.disable();
    }
    else {
      const marker = L.marker(point, { icon: pinIcon, draggable: Boolean(onSelect), autoPan: true }).addTo(map);
      marker.on("dragend", () => {
        const location = marker.getLatLng();
        onSelectRef.current?.({ latitude: location.lat, longitude: location.lng });
      });
      markerRef.current = marker;
    }
  }, [position, onSelect]);

  return <div className={large ? "relative h-full min-h-[300px] w-full" : "relative h-[290px] w-full"}>
    <div ref={containerRef} className="h-full w-full rounded-md" aria-label={onSelect ? "Choose property location on map" : "Property location map"} />
    {mapTilerKey && <div className="property-map-tools">
      {large && <div className="property-map-search">
        <input aria-label="Search places in Nepal" autoComplete="off" placeholder="Search places in Nepal" value={search} onChange={(event) => { setSearch(event.target.value); setPlaces([]); setSearchError(false); }} />
        {(places.length > 0 || searchError) && <div className="property-map-results" role="listbox" aria-label="Place results">
          {searchError ? <p>Place search is unavailable. You can still choose a point on the map.</p> : places.map((place) =>
            <button type="button" role="option" aria-selected="false" key={place.id} onClick={() => choosePlace(place)}>{place.place_name}</button>
          )}
        </div>}
      </div>}
      <select aria-label="Map layer" value={layer} onChange={(event) => setLayer(event.target.value as MapLayer)}>
        <option value="streets">MapTiler streets</option>
        <option value="satellite">Satellite</option>
        <option value="openstreetmap">OpenStreetMap</option>
      </select>
    </div>}
    {mapTilerKey && layer !== "openstreetmap" && <a className="property-map-logo" href="https://www.maptiler.com/" target="_blank" rel="noopener noreferrer" aria-label="MapTiler">
      <span aria-hidden="true" />
    </a>}
  </div>;
}
