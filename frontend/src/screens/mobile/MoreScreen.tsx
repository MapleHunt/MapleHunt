import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import type { Enums } from "@maplehunt/shared";
import { Avatar, Glyph, Segmented } from "../../components/ui";
import type { GlyphName } from "../../components/ui";
import { LogoMark } from "../../components/Logo";
import { useToast } from "../../components/useToast";
import { accountLine, initials, signOut, updateDisplayName, useAuthUser } from "../../data/auth";
import { REGULATIONS_URL } from "../../data/constants";
import { harvestsCsv, shareOrDownload } from "../../data/exportCsv";
import { DEFAULT_CENTER, useGeo } from "../../data/geo";
import { install, isInstalled, isIos, useCanInstall } from "../../data/install";
import { deleteRecord } from "../../data/records";
import { updateSettings, useSettings } from "../../data/settings";
import type { MapStyle } from "../../data/settings";
import { startSimulation, stopSimulation, useSimulation } from "../../data/simulation";
import { syncNow, useSyncStatus } from "../../data/sync";
import { SPECIES, formatDate, formatTime, maskTag, speciesLabel, useHarvests, useHuntDays } from "../../data/useRecords";
import { MobileHeader } from "../../layout/MobileShell";
import { clearSavedMaps, useSavedAreas } from "../../map/offlineArea";
import { useAppState } from "../../state/AppState";
import type { ShareInterval } from "../../state/AppState";
import { harvestAnimal } from "../../data/animals";
import "./mobile-screens.css";

// Your account and settings, laid out like the phone's own Settings app.

type Tone = "green" | "orange" | "blue" | "gray" | "red" | "purple";

function Row({ glyph, tone, title, sub, value, chevron, children }: { glyph: GlyphName; tone: Tone; title: ReactNode; sub?: ReactNode; value?: ReactNode; chevron?: boolean; children?: ReactNode }) {
  return (
    <>
      <span className={`mm-row-icon mm-tone-${tone}`}>
        <Glyph name={glyph} size={18} strokeWidth={2.1} />
      </span>
      <span className="mm-row-text">
        <span className="mm-row-title">{title}</span>
        {sub && <span className="mm-row-sub">{sub}</span>}
      </span>
      {value !== undefined && <span className="mm-row-value">{value}</span>}
      {children}
      {chevron && <Glyph name="chevronRight" size={18} className="mm-row-chevron" />}
    </>
  );
}

function ToggleRow({ glyph, tone, title, sub, checked, onChange }: { glyph: GlyphName; tone: Tone; title: string; sub?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="mm-row mm-row-button">
      <Row glyph={glyph} tone={tone} title={title} sub={sub}>
        <input type="checkbox" className="dm-toggle" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      </Row>
    </label>
  );
}

const styleNames: Record<MapStyle, string> = { terrain: "Terrain", satellite: "Satellite", plain: "Plain" };
const styleKeys = Object.keys(styleNames) as MapStyle[];
const styleLabels = styleKeys.map((k) => styleNames[k]);

function useStorageUsed(): string | null {
  const [used, setUsed] = useState<string | null>(null);
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => {
      const mb = (e.usage ?? 0) / 1024 / 1024;
      setUsed(mb < 1 ? "Under 1 MB" : `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`);
    });
  }, []);
  return used;
}

export function MoreScreen() {
  const user = useAuthUser();
  const navigate = useNavigate();
  const sync = useSyncStatus();
  const harvests = useHarvests();
  const days = useHuntDays();
  const areas = useSavedAreas();
  const sim = useSimulation();
  const settings = useSettings();
  const { position } = useGeo();
  const { shareInterval, setShareInterval } = useAppState();
  const canInstall = useCanInstall();
  const storage = useStorageUsed();
  const { show, toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name ?? "");
  const synced = sync.pending === 0 && !sync.error;

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    try {
      await updateDisplayName(name);
      setEditing(false);
      show("Name updated");
    } catch {
      show("Couldn't save. Try again with signal.");
    }
  }

  return (
    <>
      <MobileHeader kicker="Settings" title="More" />
      <div className="m-body mm">
        <div className="mm-profile">
          <Avatar initials={initials(user?.name ?? "?")} tone="dark" size={56} fontSize={19} />
          {editing ? (
            <form className="mm-name-form" onSubmit={(e) => void saveName(e)}>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="Your name" />
              <button type="submit" className="mm-name-save" disabled={!name.trim()}>
                Save
              </button>
            </form>
          ) : (
            <>
              <div className="mm-profile-text">
                <p className="mm-name">{user?.name}</p>
                <p className="mm-sub">{accountLine(user)}</p>
                <p className={synced ? "mm-sync mm-sync-ok" : "mm-sync mm-sync-warn"}>
                  <Glyph name={synced ? "cloudCheck" : "sync"} size={14} strokeWidth={2.2} />
                  {synced ? "Everything's synced" : `${sync.pending} waiting to sync`}
                </p>
              </div>
              <button
                type="button"
                className="mm-edit"
                aria-label="Change your name"
                onClick={() => {
                  setName(user?.name ?? "");
                  setEditing(true);
                }}
              >
                <Glyph name="pencil" size={18} />
              </button>
            </>
          )}
        </div>

        <div className="mm-stats">
          <div className="mm-stat">
            <span className="mm-stat-num">{harvests.length}</span>
            <span className="mm-stat-label">Harvest{harvests.length === 1 ? "" : "s"}</span>
          </div>
          <div className="mm-stat">
            <span className="mm-stat-num">{days.length}</span>
            <span className="mm-stat-label">Day{days.length === 1 ? "" : "s"} out</span>
          </div>
          <div className="mm-stat">
            <span className="mm-stat-num">{areas.length}</span>
            <span className="mm-stat-label">Saved map{areas.length === 1 ? "" : "s"}</span>
          </div>
        </div>

        <h2 className="mm-group-title">Map</h2>
        <div className="mm-group">
          <div className="mm-row mm-row-stack">
            <Row glyph="layers" tone="green" title="Map style" sub={settings.mapStyle === "satellite" ? "Satellite needs signal" : undefined} />
            <Segmented label="Map style" options={styleLabels} value={styleNames[settings.mapStyle]} onChange={(v) => updateSettings({ mapStyle: styleKeys[styleLabels.indexOf(v)] ?? "terrain" })} />
          </div>
          {areas.length === 0 ? (
            <Link to="/map" className="mm-row mm-row-button">
              <Row glyph="download" tone="green" title="Save a map for offline" sub="Map → layers → Save this area" chevron />
            </Link>
          ) : (
            areas.map((a) => (
              <div key={a.id} className="mm-row">
                <Row glyph="map" tone="green" title={a.name} sub={`Saved ${formatDate(a.savedAt)}`}>
                  <Glyph name="checkCircle" size={20} className="mm-ok" />
                </Row>
              </div>
            ))
          )}
        </div>

        <h2 className="mm-group-title">Hunting</h2>
        <div className="mm-group">
          <label className="mm-row mm-row-button">
            <Row glyph="tag" tone="orange" title="Usually hunting">
              <select
                className="mm-select"
                value={settings.defaultSpecies}
                onChange={(e) => updateSettings({ defaultSpecies: e.target.value as Enums<"species_t"> })}
                aria-label="Usually hunting"
              >
                {SPECIES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <Glyph name="chevronDown" size={16} className="mm-row-chevron" />
            </Row>
          </label>
          <label className="mm-row mm-row-button">
            <Row glyph="radio" tone="blue" title="Share my spot every" sub="Shorter uses more battery">
              <select className="mm-select" value={shareInterval} onChange={(e) => setShareInterval(e.target.value as ShareInterval)} aria-label="Share my spot every">
                <option value="30 s">30 sec</option>
                <option value="60 s">1 min</option>
                <option value="120 s">2 min</option>
              </select>
              <Glyph name="chevronDown" size={16} className="mm-row-chevron" />
            </Row>
          </label>
          <ToggleRow glyph="eye" tone="purple" title="Keep screen on" sub="While a hunt is running" checked={settings.keepAwake} onChange={(v) => updateSettings({ keepAwake: v })} />
          <ToggleRow glyph="wave" tone="red" title="Vibrate on alerts" sub="Party too far, closed land" checked={settings.vibrate} onChange={(v) => updateSettings({ vibrate: v })} />
        </div>

        <h2 className="mm-group-title">Party</h2>
        <div className="mm-group">
          <Link to="/party/invite" className="mm-row mm-row-button">
            <Row glyph="qr" tone="orange" title="Invite your crew" chevron />
          </Link>
          <Link to="/party" className="mm-row mm-row-button">
            <Row glyph="party" tone="green" title="Party and radio" chevron />
          </Link>
          <button
            type="button"
            className="mm-row mm-row-button"
            onClick={() => {
              if (sim.active) return stopSimulation();
              void startSimulation(position ?? DEFAULT_CENTER, Number.parseInt(shareInterval, 10) * 1000);
              navigate("/map");
            }}
          >
            <Row glyph={sim.active ? "stop" : "play"} tone={sim.active ? "red" : "gray"} title={sim.active ? "End demo party" : "Try a demo party"} sub={sim.active ? undefined : "Two pretend hunters, for practice"} value={sim.active ? "On" : undefined} />
          </button>
        </div>

        <h2 className="mm-group-title">My harvests</h2>
        <div className="mm-group">
          {harvests.length === 0 ? (
            <Link to="/log" className="mm-row mm-row-button">
              <Row glyph="plus" tone="orange" title="Log your first harvest" chevron />
            </Link>
          ) : (
            <>
              {harvests.map((h) => (
                <div key={h.id} className="mm-row">
                  <Row
                    glyph="tag"
                    tone="orange"
                    title={
                      <span className="mm-cap">
                        {harvestAnimal(h)} · {h.sex} · {h.age_class}
                      </span>
                    }
                    sub={`${formatDate(h.harvested_at)} ${formatTime(h.harvested_at)} · ${h.wmu_code ? `WMU ${h.wmu_code}` : "No WMU"}${h.tag_number ? ` · ${maskTag(h.tag_number)}` : ""}`}
                  >
                    <span className="mm-row-actions">
                      <button type="button" aria-label="Edit harvest" onClick={() => navigate(`/log?edit=${h.id}`)}>
                        <Glyph name="pencil" size={18} />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete harvest"
                        className="mm-danger"
                        onClick={() => {
                          if (confirm("Delete this harvest? This can't be undone.")) void deleteRecord("harvest_records", h.id);
                        }}
                      >
                        <Glyph name="trash" size={18} />
                      </button>
                    </span>
                  </Row>
                </div>
              ))}
              <button type="button" className="mm-row mm-row-button" onClick={() => void shareOrDownload("maplehunt-harvests.csv", harvestsCsv(harvests))}>
                <Row glyph="send" tone="blue" title="Export as spreadsheet" sub="Share or save a CSV" chevron />
              </button>
            </>
          )}
        </div>

        <h2 className="mm-group-title">Sync and storage</h2>
        <div className="mm-group">
          <button type="button" className="mm-row mm-row-button" disabled={sync.phase === "syncing"} onClick={() => void syncNow().then(() => show(navigator.onLine ? "Synced" : "No signal. We'll sync when you're back."))}>
            <Row glyph="sync" tone="blue" title={sync.phase === "syncing" ? "Syncing…" : "Sync now"} value={synced ? "Up to date" : `${sync.pending} waiting`} />
          </button>
          <button
            type="button"
            className="mm-row mm-row-button"
            onClick={() => {
              if (!confirm("Remove saved maps? You'll need signal to see those areas again.")) return;
              void clearSavedMaps().then(() => show("Saved maps removed"));
            }}
          >
            <Row glyph="trash" tone="gray" title="Remove saved maps" value={storage ?? undefined} />
          </button>
        </div>
        {(sync.error || sync.failed > 0) && (
          <p className="mm-footnote mm-footnote-warn">
            {sync.error}
            {sync.failed > 0 && ` ${sync.failed} record(s) were turned down by the server, maybe from a party you left.`}
          </p>
        )}

        <h2 className="mm-group-title">Help</h2>
        <div className="mm-group">
          <a href={REGULATIONS_URL} target="_blank" rel="noopener noreferrer" className="mm-row mm-row-button">
            <Row glyph="book" tone="green" title="Ontario hunting regulations" chevron />
          </a>
          {!isInstalled() && (canInstall || isIos()) && (
            <button
              type="button"
              className="mm-row mm-row-button"
              onClick={() => {
                if (canInstall) void install();
                else show("Tap Share, then “Add to Home Screen”");
              }}
            >
              <Row glyph="download" tone="orange" title="Add to home screen" sub="Opens full screen, like any app" chevron />
            </button>
          )}
        </div>

        <div className="mm-group mm-group-solo">
          <button
            type="button"
            className="mm-row mm-row-button mm-row-signout"
            onClick={() => {
              if (sync.pending > 0 && !confirm(`${sync.pending} record(s) haven't synced and will be lost. Sign out anyway?`)) return;
              void signOut();
            }}
          >
            <Row glyph="logout" tone="red" title="Sign out" />
          </button>
        </div>
        <p className="mm-footnote">Signing out clears this phone. Sync first if anything's waiting.</p>

        <div className="mm-about">
          <LogoMark size={28} />
          <span>MapleHunt for Ontario hunters</span>
        </div>
      </div>
      {toast}
    </>
  );
}
