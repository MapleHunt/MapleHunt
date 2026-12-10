import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Button, Glyph } from "../../components/ui";
import { useToast } from "../../components/useToast";
import { initials, useAuthUser } from "../../data/auth";
import { DEFAULT_CENTER, placeLine, useGeo } from "../../data/geo";
import { endHunt, formatDuration, startHunt, useActiveHunt } from "../../data/hunt";
import { useParty } from "../../data/party";
import { MESSAGE_TEXT, usePartyMessages } from "../../data/messages";
import { memberProblemText, usePartyRange } from "../../data/partyRange";
import { useSimulation } from "../../data/simulation";
import { connectionLabel, useRadio } from "../../data/radio";
import { parsePointText } from "../../data/records";
import { syncLabel, useSyncStatus } from "../../data/sync";
import { speciesLabel, useHarvests, useObservations } from "../../data/useRecords";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import { RealMap } from "../../map/RealMap";
import type { MapHandle, MapMember, MapPin } from "../../map/RealMap";
import { usePackInUse, usePackStatus } from "../../map/mapPack";
import { saveAreaOffline } from "../../map/offlineArea";
import { useViewOverlay } from "../../map/viewOverlay";
import { ATTRIBUTION } from "../../map/mapStyle";
import { StylePicker } from "../../map/StylePicker";
import { useSettings } from "../../data/settings";
import { buzz, useWakeLock } from "../../hooks/useWakeLock";
import { harvestAnimal } from "../../data/animals";
import "./mobile-screens.css";

// The hunt map. Everything floating over it lives in one flex column (.ms-overlay),
// so panels stack instead of overlapping. Party members and the 5 km alert come from the radio.

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function MapScreen() {
  const user = useAuthUser();
  const { position, positionError, overlay, here, crossing } = useGeo();
  const radio = useRadio();
  const range = usePartyRange();
  const sim = useSimulation();
  const { party } = useParty();
  const hunt = useActiveHunt();
  const online = useOnlineStatus();
  const sync = useSyncStatus();
  const harvests = useHarvests();
  const observations = useObservations();
  const now = useNow(true);
  const { show, toast } = useToast();
  const settings = useSettings();

  const handle = useRef<MapHandle | null>(null);
  const [mapView, setMapView] = useState<MapHandle["map"] | null>(null);
  const centered = useRef(false);
  const [sheet, setSheet] = useState(false);
  const [layers, setLayers] = useState({ wmu: true, land: true, records: true });
  const [saving, setSaving] = useState<string | null>(null);
  const pack = usePackStatus();
  const packReady = pack.state === "ready" && !pack.update;
  const usingPack = usePackInUse() !== "";
  const drawn = useViewOverlay(mapView, overlay, !usingPack);
  const [busy, setBusy] = useState(false);
  const [alertDismissed, setAlertDismissed] = useState(false);
  const [partyDismissed, setPartyDismissed] = useState(0);
  useWakeLock(!!hunt && settings.keepAwake);

  // Centre on the first GPS fix.
  useEffect(() => {
    if (position && handle.current && !centered.current) {
      centered.current = true;
      handle.current.flyTo(position, 14);
    }
  }, [position]);

  useEffect(() => {
    if (!crossing) return;
    if (crossing.warn) setAlertDismissed(false);
    else show(crossing.text);
  }, [crossing, show]);

  const messages = usePartyMessages();
  const latestMessage = messages[0];
  useEffect(() => {
    if (!latestMessage || latestMessage.fromYou) return;
    const name = range.members.find((m) => m.nodeId === latestMessage.nodeId)?.name ?? `Radio ${latestMessage.nodeId}`;
    show(`${name}: ${MESSAGE_TEXT[latestMessage.message]}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestMessage?.id, show]);

  const latestAlert = range.alerts[0];
  useEffect(() => {
    if (latestAlert && !latestAlert.warn) show(latestAlert.text);
  }, [latestAlert, show]);

  const pins = useMemo<MapPin[]>(() => {
    if (!layers.records) return [];
    const h = harvests.flatMap((r) => {
      const p = parsePointText(r.location);
      return p ? [{ id: r.id, point: p, kind: "harvest" as const, title: `${harvestAnimal(r)} harvest` }] : [];
    });
    const o = observations.flatMap((r) => {
      const p = parsePointText(r.location);
      return p ? [{ id: r.id, point: p, kind: "observation" as const, title: `${r.species} × ${r.count}` }] : [];
    });
    return [...h, ...o];
  }, [harvests, observations, layers.records]);

  const isTagHolder = sim.active || !party || party.tagHolderId === user?.id;
  const tagHolder = range.members.find((m) => m.isTagHolder);
  const tagHolderName = tagHolder?.isYou ? "you" : (tagHolder?.name ?? "the tag holder");
  const ringCenter = tagHolder?.position ?? (hunt && isTagHolder ? position : null);

  const memberMarkers = useMemo<MapMember[]>(
    () =>
      range.members.flatMap((m) =>
        m.isYou || !m.position
          ? []
          : [{ id: m.nodeId, point: m.position, initials: initials(m.name), status: m.status, title: `${m.name}${m.isTagHolder ? " (tag holder)" : ""}` }],
      ),
    [range.members],
  );

  const problems = range.members.filter((m) => memberProblemText(m, tagHolderName, now) !== null);
  const latestWarn = range.alerts.find((a) => a.warn)?.id ?? 0;
  const partyText =
    problems.length > 0 && latestWarn > partyDismissed ? problems.map((m) => memberProblemText(m, tagHolderName, now)).join(" ") : null;
  const offWmu = hunt && party?.wmuCode && here?.wmuCode && here.wmuCode !== party.wmuCode;
  const onClosed = here?.land.status === "closed";
  const initialCenter = position ?? (overlay ? { lon: overlay.center[0], lat: overlay.center[1] } : DEFAULT_CENTER);

  async function toggleHunt() {
    setBusy(true);
    try {
      if (hunt) {
        await endHunt();
        show("Hunt saved");
      } else {
        await startHunt({ partyId: party?.id ?? null, wmuCode: here?.wmuCode ?? party?.wmuCode ?? null, species: party?.species ?? settings.defaultSpecies });
        setAlertDismissed(false);
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveArea() {
    const center = position ?? (handle.current ? { lon: handle.current.map.getCenter().lng, lat: handle.current.map.getCenter().lat } : null);
    if (!center) return;
    try {
      setSaving("Starting…");
      await saveAreaOffline(center, here?.wmuCode ? `WMU ${here.wmuCode}` : "Saved area", (d, t) => setSaving(`Saving… ${Math.round((d / t) * 100)}%`));
      show("Saved. This area works offline now.");
    } catch (err) {
      show(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(null);
    }
  }

  const landAlert = onClosed
    ? `You're on closed land${here?.land.area?.name ? ` (${here.land.area.name})` : ""}. No hunting here.`
    : offWmu
      ? `You've left WMU ${party?.wmuCode}. This is WMU ${here?.wmuCode}.`
      : crossing?.warn
        ? crossing.text
        : null;
  const alertText = partyText ?? (alertDismissed ? null : landAlert);
  const showAlert = alertText !== null;

  useEffect(() => {
    if (alertText && settings.vibrate) buzz();
  }, [alertText, settings.vibrate]);

  function showProblem() {
    const target = partyText ? problems.find((m) => !m.isYou)?.position ?? position : position;
    if (target) handle.current?.flyTo(target, partyText ? 12 : 14);
  }

  function dismissAlert() {
    if (partyText) setPartyDismissed(latestWarn);
    else setAlertDismissed(true);
  }

  const land = here?.land.status;
  const placeTitle = !position
    ? (positionError ?? "Finding you…")
    : !here
      ? online
        ? "Checking this spot…"
        : "No land data here yet"
      : land === "crown"
        ? "Crown land"
        : land === "closed"
          ? "Closed to hunting"
          : "Private or unmapped";
  const wmuText = here?.wmuCode ? `WMU ${here.wmuCode}` : here ? "No WMU" : null;
  const placeSub = here ? [land === "crown" ? "Open to hunt" : land === "check" ? "Ask before you hunt" : null, wmuText].filter(Boolean).join(" · ") : null;
  const radioOn = radio.connection === "connected" || sim.active;
  const meta = [
    position ? `GPS ±${Math.round(position.accuracy)} m` : null,
    online ? null : "No signal",
    sync.pending > 0 ? `${sync.pending} to sync` : null,
  ].filter(Boolean);

  return (
    <section className="ms">
      <h1 className="visually-hidden">Map</h1>
      <RealMap
        className="ms-map"
        attribution={false}
        initialCenter={initialCenter}
        initialZoom={position ? 14 : 9}
        you={position && user ? { position, initials: initials(user.name) } : null}
        overlay={drawn}
        showWmu={layers.wmu}
        showLand={layers.land}
        ringAround={ringCenter}
        pins={pins}
        members={memberMarkers}
        onReady={(h) => {
          handle.current = h;
          setMapView(h.map);
          h.map.dragRotate.disable();
          h.map.touchZoomRotate.disableRotation();
        }}
      />

      <div className="ms-overlay">
        <div className="ms-top">
          <div className={`ms-status ms-card${!here ? " ms-status-loading" : ""}`}>
            <span className={`ms-land ms-land-${land ?? "none"}`} aria-hidden />
            <div className="ms-status-text">
              <p className="ms-kicker">
                {hunt ? (
                  <>
                    <span className="ms-live-dot" aria-hidden />
                    Hunting · {formatDuration(now - hunt.startedAt)}
                  </>
                ) : (
                  "You're on"
                )}
              </p>
              <p className="ms-place">{placeTitle}</p>
              {placeSub && <p className="ms-place-sub">{placeSub}</p>}
            </div>
            <div className="ms-status-side">
              <span className={radioOn ? "ms-radio ms-radio-on" : "ms-radio"} title={sim.active ? "Demo party" : connectionLabel(radio.connection)}>
                <Glyph name="radio" size={16} strokeWidth={2.2} />
                {sim.active ? "Demo" : radioOn ? "Radio" : "No radio"}
              </span>
              {meta.length > 0 && <span className="ms-meta">{meta.join(" · ")}</span>}
            </div>
          </div>

          {showAlert && (
            <div className="ms-alert" role="alert">
              <span className="ms-alert-icon">
                <Glyph name="alert" size={20} strokeWidth={2.2} />
              </span>
              <p className="ms-alert-text">{alertText}</p>
              <div className="ms-alert-actions">
                <button type="button" className="ms-alert-view" onClick={showProblem}>
                  Show me
                </button>
                <button type="button" className="ms-alert-dismiss" onClick={dismissAlert}>
                  Got it
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="ms-tools">
          <button type="button" className="ms-tool" aria-label="Centre on my location" disabled={!position} onClick={() => position && handle.current?.flyTo(position, 15)}>
            <Glyph name="locate" size={22} />
          </button>
          <button type="button" className={sheet ? "ms-tool ms-tool-on" : "ms-tool"} aria-label="Map layers" aria-expanded={sheet} onClick={() => setSheet((s) => !s)}>
            <Glyph name="layers" size={22} />
          </button>
        </div>

        <div className="ms-bottom">
          <div className="ms-actions">
            <Link to="/log" className="ms-log">
              <Glyph name="plus" size={20} strokeWidth={2.4} />
              <span>Log harvest</span>
            </Link>
            {hunt ? (
              <Button variant="dark" glyph="stop" disabled={busy} onClick={() => void toggleHunt()}>
                End hunt
              </Button>
            ) : (
              <Button glyph="navigate" disabled={busy} onClick={() => void toggleHunt()}>
                Start hunt
              </Button>
            )}
          </div>
          <p className="ms-credit">Land: Ontario GeoHub · {ATTRIBUTION[settings.mapStyle]}</p>
        </div>
      </div>

      {sheet && (
        <>
          <button type="button" className="ms-scrim" aria-label="Close map layers" onClick={() => setSheet(false)} />
          <div className="ms-sheet" role="dialog" aria-label="Map layers">
            <span className="ms-sheet-grip" aria-hidden />
            <div className="ms-sheet-head">
              <p className="ms-sheet-title">Map</p>
              <button type="button" className="ms-sheet-done" onClick={() => setSheet(false)}>
                Done
              </button>
            </div>

            <StylePicker />
            {settings.mapStyle === "satellite" && !online && <p className="ms-sheet-note">Satellite needs signal. You'll see the plain map until you're back in range.</p>}

            <div className="ms-sheet-group">
              <label className="dm-toggle-row">
                <span className="ms-toggle-text">
                  WMU lines
                  <span className="ms-toggle-sub">
                    <i className="ms-swatch ms-swatch-wmu" /> Unit boundaries
                  </span>
                </span>
                <input type="checkbox" className="dm-toggle" checked={layers.wmu} onChange={() => setLayers((l) => ({ ...l, wmu: !l.wmu }))} />
              </label>
              <label className="dm-toggle-row">
                <span className="ms-toggle-text">
                  Land access
                  <span className="ms-toggle-sub">
                    <i className="ms-swatch ms-swatch-crown" /> Crown <i className="ms-swatch ms-swatch-check" /> Private <i className="ms-swatch ms-swatch-closed" /> Closed
                  </span>
                </span>
                <input type="checkbox" className="dm-toggle" checked={layers.land} onChange={() => setLayers((l) => ({ ...l, land: !l.land }))} />
              </label>
              <label className="dm-toggle-row">
                <span className="ms-toggle-text">
                  My harvests and sightings
                  <span className="ms-toggle-sub">Pins for what you've logged</span>
                </span>
                <input type="checkbox" className="dm-toggle" checked={layers.records} onChange={() => setLayers((l) => ({ ...l, records: !l.records }))} />
              </label>
            </div>

            <Button variant="outline" size="md" glyph={packReady ? "checkCircle" : "download"} block disabled={!online || saving !== null || packReady} onClick={() => void saveArea()}>
              {saving ?? (pack.state === "none" ? "Save this area for offline" : packReady ? "Offline map saved" : "Download offline map")}
            </Button>
            <p className="ms-sheet-note">{pack.state === "none" ? "Keeps 8 km around you, for when you lose signal." : "Your whole hunt area, ready for when you lose signal."}</p>
          </div>
        </>
      )}
      {toast}
    </section>
  );
}
