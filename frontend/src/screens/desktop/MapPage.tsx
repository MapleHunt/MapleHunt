import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { Button, Divider, Glyph, Icon, StatusBadge } from "../../components/ui";
import type { BadgeTone } from "../../components/ui";
import { DEFAULT_CENTER, useGeo, usePlaceCheck } from "../../data/geo";
import { formatPoint, parsePointText } from "../../data/records";
import type { Point } from "../../data/records";
import { formatDate, speciesLabel, useHarvests, useObservations } from "../../data/useRecords";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import { RealMap } from "../../map/RealMap";
import type { MapHandle, MapPin } from "../../map/RealMap";
import { usePackInUse, usePackStatus } from "../../map/mapPack";
import { saveAreaOffline } from "../../map/offlineArea";
import { useViewOverlay } from "../../map/viewOverlay";
import { initials, useAuthUser } from "../../data/auth";
import type { MapStyle } from "../../data/settings";
import { StylePicker } from "../../map/StylePicker";
import { harvestAnimal } from "../../data/animals";
import "../mobile/mobile-screens.css";
import "./desktop-screens.css";

// Planning map. Click anywhere (or a pin) for a land check. Same map styles as the phone.


const layerNames = ["WMU boundaries", "Crown land", "My harvests", "My observations"] as const;
type LayerName = (typeof layerNames)[number];

const statusBadge: Record<string, { tone: BadgeTone; text: string; category: string }> = {
  crown: { tone: "ok", text: "Open to hunt", category: "Crown land" },
  closed: { tone: "danger", text: "Closed", category: "No hunting" },
  check: { tone: "warn", text: "Get permission", category: "Private or unmapped" },
};

export function MapPage() {
  const { overlay, position, here, checkAt, loadOverlayAt } = useGeo();
  const online = useOnlineStatus();
  const harvests = useHarvests();
  const observations = useObservations();
  const handle = useRef<MapHandle | null>(null);
  const [mapView, setMapView] = useState<MapHandle["map"] | null>(null);
  const [layers, setLayers] = useState<Record<LayerName, boolean>>({ "WMU boundaries": true, "Crown land": true, "My harvests": true, "My observations": true });
  const [selected, setSelected] = useState<{ point: Point; pinId?: string; title: string } | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const pack = usePackStatus();
  const packReady = pack.state === "ready" && !pack.update;
  const usingPack = usePackInUse() !== "";
  const drawn = useViewOverlay(mapView, overlay, !usingPack);
  const toggle = (name: LayerName) => setLayers((l) => ({ ...l, [name]: !l[name] }));
  const user = useAuthUser();
  const [previewStyle, setPreviewStyle] = useState<MapStyle | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [selected]);

  const pins = useMemo<MapPin[]>(() => {
    const out: MapPin[] = [];
    if (layers["My harvests"])
      for (const h of harvests) {
        const p = parsePointText(h.location);
        if (p) out.push({ id: h.id, point: p, kind: "harvest", title: `${harvestAnimal(h)} · ${formatDate(h.harvested_at)}` });
      }
    if (layers["My observations"])
      for (const o of observations) {
        const p = parsePointText(o.location);
        if (p) out.push({ id: o.id, point: p, kind: "observation", title: `${o.count} ${o.species}` });
      }
    return out;
  }, [harvests, observations, layers]);

  const initialCenter = pins[0]?.point ?? position ?? (overlay ? { lon: overlay.center[0], lat: overlay.center[1] } : DEFAULT_CENTER);
  const localCheck = selected ? checkAt(selected.point) : null;
  // Database answer when online (works anywhere), cached polygons otherwise.
  const check = usePlaceCheck(selected?.point ?? null);

  // If the clicked spot is outside the saved land data, cache polygons around it for offline use.
  useEffect(() => {
    if (selected && !localCheck && online) void loadOverlayAt(selected.point);
  }, [selected, localCheck, online, loadOverlayAt]);

  // Without a GPS fix, load land data for wherever the map starts.
  useEffect(() => {
    if (!overlay && !position) void loadOverlayAt(initialCenter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const badge = check ? statusBadge[check.land.status]! : null;
  // Only name a WMU we actually know the point is in (never just "the first one loaded").
  const wmuTitle = selected ? check?.wmuCode : here?.wmuCode;

  async function saveArea() {
    const map = handle.current?.map;
    if (!map) return;
    const c = map.getCenter();
    try {
      setSaving("Starting…");
      await saveAreaOffline({ lon: c.lng, lat: c.lat }, wmuTitle ? `WMU ${wmuTitle}` : "Saved area", (d, t) => setSaving(`Saving ${Math.round((d / t) * 100)}%`));
      setSaving("Saved ✓");
      setTimeout(() => setSaving(null), 2000);
    } catch (err) {
      setSaving(null);
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="dm">
      <div className="dm-toolbar">
        <Icon name="d2-map-dark.svg" size={20} />
        <div className="dm-context">
          <h2 className="d-card-title">{wmuTitle ? `WMU ${wmuTitle}` : "Map"}{selected ? ` · ${selected.title}` : ""}</h2>
          <p className="d-small-muted">Click anywhere to check the land.</p>
        </div>
        <Button size="desk" icon="d2-bookmark.svg" disabled={!online || saving !== null || packReady} onClick={() => void saveArea()}>
          {saving ?? (pack.state === "none" ? "Save this area for offline" : packReady ? "Offline map saved" : "Download offline map")}
        </Button>
      </div>

      <div className="dm-workspace">
        <div className="dm-canvas">
          <RealMap
            className="dm-map"
            initialCenter={initialCenter}
            initialZoom={pins.length || position ? 12 : 8}
            you={position && user ? { position, initials: initials(user.name) } : null}
            styleOverride={previewStyle}
            overlay={drawn}
            showWmu={layers["WMU boundaries"]}
            showLand={layers["Crown land"]}
            pins={pins}
            selectedPin={selected?.pinId ?? null}
            onPinClick={(id) => {
              const pin = pins.find((p) => p.id === id);
              if (pin) setSelected({ point: pin.point, pinId: id, title: pin.title });
            }}
            onMapClick={(point) => setSelected({ point, title: "Selected point" })}
            onReady={(h) => {
              handle.current = h;
              setMapView(h.map);
              h.map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
            }}
          />

          <div className="dm-layers">
            <p className="dm-layers-title">
              <Icon name="d2-layers-dark.svg" size={18} />
              Map
            </p>
            <StylePicker className="dm-styles" onPreview={setPreviewStyle} />
            {layerNames.map((name) => (
              <label key={name} className="dm-toggle-row">
                {name}
                <input type="checkbox" className="dm-toggle" checked={layers[name]} onChange={() => toggle(name)} />
              </label>
            ))}
          </div>

          <div className="dm-zoom">
            <Button variant="outline" size="desk" aria-label="Centre on my location" disabled={!position} onClick={() => position && handle.current?.flyTo(position, 14)}>
              <Glyph name="locate" size={18} />
            </Button>
            <Button variant="outline" size="desk" aria-label="Zoom in" onClick={() => handle.current?.map.zoomIn()}>
              +
            </Button>
            <Button variant="outline" size="desk" aria-label="Zoom out" onClick={() => handle.current?.map.zoomOut()}>
              −
            </Button>
          </div>

          <div className="dm-legend">
            <span>
              <i className="ms-swatch ms-swatch-crown" /> Crown land
            </span>
            <span>
              <i className="ms-swatch ms-swatch-check" /> Private or unmapped
            </span>
            <span>
              <i className="ms-swatch ms-swatch-closed" /> Closed
            </span>
            <span>
              <i className="ms-swatch ms-swatch-wmu" /> WMU line
            </span>
            <span>
              <i className="dm-dot dm-dot-harvest" /> Harvest
            </span>
            <span>
              <i className="dm-dot dm-dot-obs" /> Sighting
            </span>
          </div>
        </div>

        <aside className="dm-panel">
          <div className="dm-panel-head">
            <h3 className="dm-panel-title">Land check</h3>
            {selected && (
              <button type="button" className="dm-close" aria-label="Clear selection" onClick={() => setSelected(null)}>
                <Glyph name="x" size={18} />
              </button>
            )}
          </div>

          {!selected ? (
            <div className="dm-empty" key="empty">
              <div className="dm-empty-art" aria-hidden>
                <span className="dm-empty-ring" />
                <span className="dm-empty-ring dm-empty-ring-2" />
                <Glyph name="pin" size={28} strokeWidth={2} />
              </div>
              <p className="dm-empty-title">Pick a spot</p>
              <p className="dm-empty-sub">Click anywhere on the map to see the WMU and whether you can hunt there.</p>
              {pins.length > 0 && (
                <div className="dm-recent">
                  <p className="dm-recent-label">Your spots</p>
                  {pins.slice(0, 4).map((pin) => (
                    <button
                      key={pin.id}
                      type="button"
                      className="dm-recent-row"
                      onClick={() => {
                        setSelected({ point: pin.point, pinId: pin.id, title: pin.title });
                        handle.current?.flyTo(pin.point, 14);
                      }}
                    >
                      <span className={pin.kind === "harvest" ? "dm-dot dm-dot-harvest" : "dm-dot dm-dot-obs"} />
                      <span className="dm-recent-text">{pin.title}</span>
                      <Glyph name="chevronRight" size={16} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="dm-result" key={`${selected.point.lat},${selected.point.lon}`}>
              {check ? (
                <div className={`dm-verdict dm-verdict-${check.land.status}`}>
                  <span className="dm-verdict-icon">
                    <Glyph name={check.land.status === "crown" ? "checkCircle" : check.land.status === "closed" ? "x" : "alert"} size={24} strokeWidth={2.2} />
                  </span>
                  <div>
                    <p className="dm-verdict-title">{check.land.status === "crown" ? "You can hunt here" : check.land.status === "closed" ? "No hunting here" : "Ask before you hunt"}</p>
                    <p className="dm-verdict-sub">{check.land.status === "crown" ? "Crown land, open to hunting" : check.land.status === "closed" ? "This land is closed to hunting" : "Private or unmapped land"}</p>
                  </div>
                </div>
              ) : (
                <div className="dm-verdict dm-verdict-loading">
                  <span className="dm-verdict-icon">
                    <span className="dm-spinner" />
                  </span>
                  <div>
                    <p className="dm-verdict-title">{online ? "Checking this spot…" : "No land data here"}</p>
                    <p className="dm-verdict-sub">{online ? "One moment" : "Connect to load it"}</p>
                  </div>
                </div>
              )}

              <div className="dm-tiles">
                <div className="dm-tile">
                  <span className="dm-tile-label">WMU</span>
                  <span className="dm-tile-value">{check ? (check.wmuCode ?? "—") : "…"}</span>
                </div>
                <div className="dm-tile">
                  <span className="dm-tile-label">Land</span>
                  <span className="dm-tile-value dm-tile-small">
                    {check ? (check.land.area ? (check.land.area.category === "crown" ? "Crown" : check.land.area.category) : badge!.category) : "…"}
                  </span>
                </div>
              </div>

              <div className="dm-where">
                <p className="dm-kicker">{selected.pinId ? "Your pin" : "Spot you picked"}</p>
                <p className="dm-place-name">{check?.land.area?.name ?? selected.title}</p>
                <button
                  type="button"
                  className="dm-coords"
                  title="Copy coordinates"
                  onClick={() => void navigator.clipboard?.writeText(`${selected.point.lat.toFixed(5)}, ${selected.point.lon.toFixed(5)}`).then(() => setCopied(true))}
                >
                  {formatPoint(selected.point)}
                  <Glyph name={copied ? "check" : "copy"} size={15} />
                </button>
              </div>

              <div className="dm-actions">
                <Button variant="outline" size="desk" onClick={() => handle.current?.flyTo(selected.point, 15)}>
                  Zoom in here
                </Button>
                <Button variant="outline" size="desk" onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${selected.point.lat},${selected.point.lon}`, "_blank", "noopener")}>
                  Directions
                </Button>
              </div>

              <p className="dm-caution">
                <Glyph name="info" size={16} />
                Local closures may still apply. Always check access and the rules. Land data: Ontario GeoHub.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
