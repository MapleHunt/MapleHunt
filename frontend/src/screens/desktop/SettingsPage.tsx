import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import type { Enums } from "@maplehunt/shared";
import { Avatar, Button, Segmented, StatusBadge } from "../../components/ui";
import { useToast } from "../../components/useToast";
import { accountLine, initials, signOut, updateDisplayName, useAuthUser } from "../../data/auth";
import { REGULATIONS_URL } from "../../data/constants";
import { kvGet, kvSet } from "../../data/db";
import { harvestsCsv, shareOrDownload } from "../../data/exportCsv";
import { DEFAULT_CENTER, useGeo } from "../../data/geo";
import { install, isInstalled, useCanInstall } from "../../data/install";
import { updateSettings, useSettings } from "../../data/settings";
import type { MapStyle } from "../../data/settings";
import { startSimulation, stopSimulation, useSimulation } from "../../data/simulation";
import { syncLabel, syncNow, useSyncStatus } from "../../data/sync";
import { SPECIES, relativeTime, useHarvests } from "../../data/useRecords";
import { PageHeading } from "../../layout/DesktopShell";
import { clearSavedMaps, useSavedAreas } from "../../map/offlineArea";
import { useAppState } from "../../state/AppState";
import type { ShareInterval } from "../../state/AppState";
import "./desktop-screens.css";

// Everything the phone's More screen has, laid out for a big screen.

const styleNames: Record<MapStyle, string> = { terrain: "Terrain", satellite: "Satellite", plain: "Plain" };
const styleKeys = Object.keys(styleNames) as MapStyle[];
const styleLabels = styleKeys.map((k) => styleNames[k]);
const intervals: readonly ShareInterval[] = ["30 s", "60 s", "120 s"];

function SettingRow({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="d-list-row ds-row">
      <div className="ds-row-text">
        <p className="d-list-title">{title}</p>
        {sub && <p className="d-small-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

function useStorageUsed(): string | null {
  const [used, setUsed] = useState<string | null>(null);
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => {
      const mb = (e.usage ?? 0) / 1024 / 1024;
      setUsed(mb < 1 ? "under 1 MB" : `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`);
    });
  }, []);
  return used;
}

export function SettingsPage() {
  const user = useAuthUser();
  const navigate = useNavigate();
  const sync = useSyncStatus();
  const settings = useSettings();
  const sim = useSimulation();
  const harvests = useHarvests();
  const areas = useSavedAreas();
  const { position } = useGeo();
  const { shareInterval, setShareInterval } = useAppState();
  const canInstall = useCanInstall();
  const storage = useStorageUsed();
  const { show, toast } = useToast();
  const [name, setName] = useState(user?.name ?? "");
  const failed = useLiveQuery(async () => (await kvGet<Array<{ table: string; id: string; message: string }>>("syncFailed")) ?? [], [], []);

  async function saveName(event: FormEvent) {
    event.preventDefault();
    try {
      await updateDisplayName(name);
      show("Name updated");
    } catch {
      show("Couldn't save. Try again with signal.");
    }
  }

  return (
    <div className="d-page">
      <PageHeading title="Settings" subtitle="Your account, your map and how this device works." />

      <div className="ds-grid">
        <section className="d-card d-list">
          <h3 className="ds-title">Account</h3>
          <div className="d-list-row">
            <Avatar initials={initials(user?.name ?? "?")} tone="dark" size={44} />
            <div className="ds-row-text">
              <p className="d-list-title">{user?.name}</p>
              <p className="d-small-muted">{accountLine(user)}</p>
            </div>
          </div>
          <form className="ds-name" onSubmit={(e) => void saveName(e)}>
            <label className="ds-row-text">
              <span className="d-small-muted">Name your party sees</span>
              <input className="ds-input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            </label>
            <Button type="submit" variant="outline" size="desk" disabled={!name.trim() || name.trim() === user?.name}>
              Save
            </Button>
          </form>
          <SettingRow title="Sign out" sub="Clears this device. Sync first if anything's waiting.">
            <Button
              variant="outline"
              size="desk"
              onClick={() => {
                if (sync.pending > 0 && !confirm(`${sync.pending} record(s) haven't synced and will be lost. Sign out anyway?`)) return;
                void signOut();
              }}
            >
              Sign out
            </Button>
          </SettingRow>
        </section>

        <section className="d-card d-list">
          <h3 className="ds-title">Map</h3>
          <SettingRow title="Map style" sub={settings.mapStyle === "satellite" ? "Satellite needs signal" : "Terrain shows hills and works offline"}>
            <Segmented label="Map style" options={styleLabels} value={styleNames[settings.mapStyle]} onChange={(v) => updateSettings({ mapStyle: styleKeys[styleLabels.indexOf(v)] ?? "terrain" })} />
          </SettingRow>
          <SettingRow title="Saved maps" sub={`${areas.length} area${areas.length === 1 ? "" : "s"} · using ${storage ?? "…"}`}>
            <div className="ds-actions">
              <Button variant="outline" size="desk" onClick={() => navigate("/map-packs")}>
                Manage
              </Button>
              <Button
                variant="outline"
                size="desk"
                onClick={() => {
                  if (confirm("Remove saved maps? You'll need signal to see those areas again.")) void clearSavedMaps().then(() => show("Saved maps removed"));
                }}
              >
                Remove all
              </Button>
            </div>
          </SettingRow>
        </section>

        <section className="d-card d-list">
          <h3 className="ds-title">Hunting</h3>
          <SettingRow title="Usually hunting" sub="Picked first when you log a harvest">
            <select className="ds-select" value={settings.defaultSpecies} onChange={(e) => updateSettings({ defaultSpecies: e.target.value as Enums<"species_t"> })} aria-label="Usually hunting">
              {SPECIES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </SettingRow>
          <SettingRow title="Share my spot every" sub="Shorter uses more battery">
            <Segmented label="Share my spot every" variant="interval" options={intervals} value={shareInterval} onChange={setShareInterval} />
          </SettingRow>
          <label className="d-list-row ds-row">
            <span className="ds-row-text">
              <span className="d-list-title">Keep screen on</span>
              <span className="d-small-muted">While a hunt is running</span>
            </span>
            <input type="checkbox" className="dm-toggle" checked={settings.keepAwake} onChange={(e) => updateSettings({ keepAwake: e.target.checked })} />
          </label>
          <label className="d-list-row ds-row">
            <span className="ds-row-text">
              <span className="d-list-title">Vibrate on alerts</span>
              <span className="d-small-muted">On Android phones</span>
            </span>
            <input type="checkbox" className="dm-toggle" checked={settings.vibrate} onChange={(e) => updateSettings({ vibrate: e.target.checked })} />
          </label>
          <SettingRow title={sim.active ? "Demo party is on" : "Demo party"} sub="Two pretend hunters, for practice">
            <Button
              variant="outline"
              size="desk"
              onClick={() => (sim.active ? stopSimulation() : void startSimulation(position ?? DEFAULT_CENTER, Number.parseInt(shareInterval, 10) * 1000))}
            >
              {sim.active ? "End demo" : "Start demo"}
            </Button>
          </SettingRow>
        </section>

        <section className="d-card d-list">
          <h3 className="ds-title">Your data</h3>
          <SettingRow title="Sync" sub={`${syncLabel(sync)}${sync.lastSyncedAt ? ` · ${relativeTime(sync.lastSyncedAt)}` : ""}`}>
            <Button variant="outline" size="desk" disabled={sync.phase === "syncing"} onClick={() => void syncNow().then(() => show(navigator.onLine ? "Synced" : "No signal. We'll sync when you're back."))}>
              {sync.phase === "syncing" ? "Syncing…" : "Sync now"}
            </Button>
          </SettingRow>
          {sync.error && <p className="d-small-muted ds-error">{sync.error}</p>}
          {failed.map((f) => (
            <div key={`${f.table}-${f.id}`} className="d-list-row">
              <StatusBadge tone="danger">Not synced</StatusBadge>
              <p className="d-small-muted" style={{ flex: 1 }}>
                {f.table.replace("_", " ")} · {f.message}
              </p>
            </div>
          ))}
          {failed.length > 0 && (
            <Button variant="outline" size="desk" onClick={() => void kvSet("syncFailed", [])}>
              Clear this list
            </Button>
          )}
          <SettingRow title="Export harvests" sub={`${harvests.length} harvest${harvests.length === 1 ? "" : "s"} as a spreadsheet`}>
            <Button variant="outline" size="desk" disabled={harvests.length === 0} onClick={() => void shareOrDownload("maplehunt-harvests.csv", harvestsCsv(harvests))}>
              Download CSV
            </Button>
          </SettingRow>
          <SettingRow title="Ontario hunting regulations" sub="The official summary">
            <Button variant="outline" size="desk" onClick={() => window.open(REGULATIONS_URL, "_blank", "noopener")}>
              Open
            </Button>
          </SettingRow>
          {!isInstalled() && canInstall && (
            <SettingRow title="Install MapleHunt" sub="Opens in its own window, like any app">
              <Button variant="outline" size="desk" onClick={() => void install()}>
                Install
              </Button>
            </SettingRow>
          )}
        </section>
      </div>
      {toast}
    </div>
  );
}
