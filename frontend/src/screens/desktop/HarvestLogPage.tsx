import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Glyph } from "../../components/ui";
import type { GlyphName } from "../../components/ui";
import { useToast } from "../../components/useToast";
import { db } from "../../data/db";
import type { HarvestRecord } from "../../data/db";
import { useGeo } from "../../data/geo";
import { deleteRecord, formatPoint, parsePointText } from "../../data/records";
import { useSyncStatus } from "../../data/sync";
import { SPECIES, cap, formatDate, formatTime, maskTag, speciesLabel, useHarvests, useObservations, usePhoto } from "../../data/useRecords";
import { RealMap } from "../../map/RealMap";
import { harvestAnimal } from "../../data/animals";
import { AnimalMark } from "../../components/AnimalMark";
import { HarvestForm } from "../shared/HarvestForm";
import { HeroFigure, HeroLines } from "./heroParts";
import "./dashboard.css";
import "./pages.css";

// Every harvest and sighting for the season: a banner with the totals, a filterable list and the full record beside it.

function exportCsv(rows: HarvestRecord[]) {
  const header = ["date", "time", "species", "sex", "age_class", "method", "wmu", "tag_number", "latitude", "longitude"];
  const lines = rows.map((r) => {
    const p = parsePointText(r.location);
    return [formatDate(r.harvested_at), formatTime(r.harvested_at), r.species === "other" ? (r.species_other ?? "other") : r.species, r.sex, r.age_class, r.method, r.wmu_code ?? "", r.tag_number ?? "", p?.lat ?? "", p?.lon ?? ""];
  });
  const csv = [header, ...lines].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `maplehunt-harvests-${new Date().getFullYear()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}


function Filter({ label, value, onChange, options, on = value !== "" }: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]>; on?: boolean }) {
  return (
    <label className={on ? "hl-filter hl-filter-on" : "hl-filter"}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
        <path d="m6 9 6 6 6-6" />
      </svg>
    </label>
  );
}

const THIS_SEASON = String(new Date().getFullYear());
const NO_FILTERS = { season: THIS_SEASON, species: "", wmu: "", method: "" };

export function HarvestLogPage() {
  const harvests = useHarvests();
  const observations = useObservations();
  const sync = useSyncStatus();
  const { overlay } = useGeo();
  const { show, toast } = useToast();
  const [tab, setTab] = useState<"harvests" | "observations">("harvests");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);

  const seasons = useMemo(() => {
    const years = new Set(harvests.map((h) => String(new Date(h.harvested_at).getFullYear())));
    years.add(THIS_SEASON);
    return [...years].sort().reverse();
  }, [harvests]);
  const wmus = useMemo(() => [...new Set(harvests.map((h) => h.wmu_code).filter((w): w is string => !!w))].sort(), [harvests]);

  const rows = harvests.filter(
    (h) =>
      (!filters.season || String(new Date(h.harvested_at).getFullYear()) === filters.season) &&
      (!filters.species || h.species === filters.species) &&
      (!filters.wmu || h.wmu_code === filters.wmu) &&
      (!filters.method || h.method === filters.method),
  );
  const selected = rows.find((r) => r.id === selectedId) ?? rows[0] ?? null;
  const set = (key: keyof typeof NO_FILTERS) => (v: string) => setFilters((f) => ({ ...f, [key]: v }));
  const filtered = filters.species !== "" || filters.wmu !== "" || filters.method !== "" || filters.season !== THIS_SEASON;
  const seasonRows = harvests.filter((h) => String(new Date(h.harvested_at).getFullYear()) === filters.season);
  const tagged = seasonRows.filter((h) => h.tag_number).length;

  return (
    <div className="dx">
      <section className="dx-hero hx-hero">
        <HeroLines />
        <div className="dx-hero-text">
          <p className="dx-hero-kicker">Ontario · {filters.season || THIS_SEASON} season</p>
          <h1 className="dx-hero-title">Harvest log</h1>
          <p className="dx-hero-sub">
            {seasonRows.length === 0 ? "Nothing logged this season yet. When you take an animal, log it here or on your phone." : "Every animal you've taken, with when, where and how."}
          </p>
          <div className="dx-hero-actions">
            <button type="button" className="dx-btn dx-btn-primary" onClick={() => setEditing("new")}>
              <Glyph name="plus" size={18} strokeWidth={2.4} />
              Log a harvest
            </button>
            <button type="button" className="dx-btn dx-btn-glass" disabled={rows.length === 0} onClick={() => exportCsv(rows)}>
              <Glyph name="download" size={18} strokeWidth={2.1} />
              Export CSV
            </button>
          </div>
        </div>
        <div className="hx-figures">
          <HeroFigure value={seasonRows.length} label="Harvests" />
          <HeroFigure value={tagged} label="Tagged" />
          <HeroFigure value={observations.length} label="Sightings" />
          <HeroFigure value={sync.pending} label="Waiting to sync" />
        </div>
      </section>

      <div className="dx-card hl-toolbar">
        <div className="hl-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "harvests"} className={tab === "harvests" ? "hl-tab hl-tab-on" : "hl-tab"} onClick={() => setTab("harvests")}>
            Harvests <span>{rows.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === "observations"} className={tab === "observations" ? "hl-tab hl-tab-on" : "hl-tab"} onClick={() => setTab("observations")}>
            Sightings <span>{observations.length}</span>
          </button>
        </div>
        {tab === "harvests" && (
          <div className="hl-filters">
            <Filter label="Season" value={filters.season} on={filters.season !== THIS_SEASON} onChange={set("season")} options={seasons.map((s) => [s, `${s} season`])} />
            <Filter label="Species" value={filters.species} onChange={set("species")} options={[["", "All animals"], ...SPECIES.map((s): [string, string] => [s.value, s.label]), ["other", "Other"]]} />
            <Filter label="WMU" value={filters.wmu} onChange={set("wmu")} options={[["", "Any WMU"], ...wmus.map((w): [string, string] => [w, `WMU ${w}`])]} />
            <Filter
              label="Method"
              value={filters.method}
              onChange={set("method")}
              options={[
                ["", "Any method"],
                ["gun", "Gun"],
                ["bow", "Bow"],
                ["muzzleloader", "Muzzleloader"],
              ]}
            />
            {filtered && (
              <button type="button" className="hl-clear" onClick={() => setFilters(NO_FILTERS)}>
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {tab === "harvests" ? (
        <div className={selected ? "hl-grid" : "hl-grid hl-grid-solo"}>
          <section className="dx-card hl-list">
            {rows.length === 0 ? (
              <EmptyList filtered={filtered} onLog={() => setEditing("new")} onClear={() => setFilters(NO_FILTERS)} />
            ) : (
              <>
                <div className="hl-head" aria-hidden>
                  <span>Animal</span>
                  <span>When</span>
                  <span>Method</span>
                  <span>WMU</span>
                  <span>Tag</span>
                  <span>Status</span>
                </div>
                <ol className="hl-rows">
                  {rows.map((r, i) => (
                    <HarvestRow key={r.id} row={r} index={i} selected={r.id === selected?.id} onClick={() => setSelectedId(r.id)} />
                  ))}
                </ol>
              </>
            )}
          </section>

          {selected && (
            <HarvestDetail
              key={selected.id}
              row={selected}
              overlay={overlay}
              onEdit={() => setEditing(selected.id)}
              onDelete={() => {
                if (confirm("Delete this harvest?")) void deleteRecord("harvest_records", selected.id).then(() => show("Harvest deleted"));
              }}
            />
          )}
        </div>
      ) : (
        <section className="dx-card hl-list">
          <ObservationList rows={observations} />
        </section>
      )}

      {editing && (
        <div
          className="d-modal hl-scrim"
          role="dialog"
          aria-modal="true"
          aria-label={editing === "new" ? "Log harvest" : "Edit harvest"}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditing(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(null);
          }}
        >
          <div className="d-modal-card hl-modal">
            <div className="hl-modal-head">
              <div>
                <h3 className="hl-modal-title">{editing === "new" ? "Log a harvest" : "Edit harvest"}</h3>
                <p className="hl-modal-sub">{editing === "new" ? "Four quick steps. Only the animal is required." : "Change anything, then save."}</p>
              </div>
              <button type="button" className="hl-icon-btn" aria-label="Close" onClick={() => setEditing(null)}>
                <Glyph name="x" size={18} strokeWidth={2.2} />
              </button>
            </div>
            <HarvestForm
              editId={editing === "new" ? null : editing}
              onSaved={(msg) => {
                setEditing(null);
                show(msg);
              }}
            />
          </div>
        </div>
      )}
      {toast}
    </div>
  );
}

function EmptyList({ filtered, onLog, onClear }: { filtered: boolean; onLog: () => void; onClear: () => void }) {
  return (
    <div className="hl-empty">
      <div className="hl-empty-art" aria-hidden>
        <span className="dx-tone-orange">
          <Glyph name="tag" size={22} strokeWidth={2} />
        </span>
      </div>
      <p className="hl-empty-title">{filtered ? "Nothing matches" : "No harvests yet"}</p>
      <p className="hl-empty-sub">{filtered ? "Try a different season or clear the filters." : "Log one here, or on your phone in the field. It shows up here once it syncs."}</p>
      {filtered ? (
        <button type="button" className="dx-btn dx-btn-sm hl-btn-outline" onClick={onClear}>
          Clear filters
        </button>
      ) : (
        <button type="button" className="dx-btn dx-btn-primary dx-btn-sm" onClick={onLog}>
          <Glyph name="plus" size={16} strokeWidth={2.4} />
          Log a harvest
        </button>
      )}
    </div>
  );
}

function SpeciesTile({ species, other, photo, size = 44 }: { species: string; other?: string | null; photo?: string | null; size?: number }) {
  if (photo) return <img src={photo} alt="" className="hl-tile-img" style={{ width: size, height: size }} />;
  return (
    <span className="hl-tile" style={{ width: size, height: size }}>
      <AnimalMark species={species} other={other} className="hl-tile-art" />
    </span>
  );
}

function usePending(table: "harvest_records" | "observations", id: string, updatedAt: string): boolean {
  return useLiveQuery(async () => Boolean(await db.outbox.get([table, id])), [id, updatedAt], false);
}

function SyncState({ pending }: { pending: boolean }) {
  return <span className={pending ? "hl-sync hl-sync-wait" : "hl-sync"}>{pending ? "Waiting" : "Synced"}</span>;
}

function HarvestRow({ row, index, selected, onClick }: { row: HarvestRecord; index: number; selected: boolean; onClick: () => void }) {
  const photo = usePhoto(row.id, row.photo_path);
  const pending = usePending("harvest_records", row.id, row.updated_at);
  return (
    <li style={{ animationDelay: `${Math.min(index, 10) * 40 + 150}ms` }}>
      <button type="button" className={selected ? "hl-row hl-row-on" : "hl-row"} aria-pressed={selected} onClick={onClick}>
        <span className="hl-animal">
          <SpeciesTile species={row.species} other={row.species_other} photo={photo} />
          <span>
            <strong>{harvestAnimal(row)}</strong>
            <em>
              {cap(row.sex)} · {cap(row.age_class)}
            </em>
          </span>
        </span>
        <span className="hl-when">
          <strong>{formatDate(row.harvested_at)}</strong>
          <em>{formatTime(row.harvested_at)}</em>
        </span>
        <span>{cap(row.method)}</span>
        <span>{row.wmu_code ?? "—"}</span>
        <span className="hl-mono">{maskTag(row.tag_number)}</span>
        <SyncState pending={pending} />
      </button>
    </li>
  );
}

function HarvestDetail({ row, overlay, onEdit, onDelete }: { row: HarvestRecord; overlay: ReturnType<typeof useGeo>["overlay"]; onEdit: () => void; onDelete: () => void }) {
  const photo = usePhoto(row.id, row.photo_path);
  const pending = usePending("harvest_records", row.id, row.updated_at);
  const point = parsePointText(row.location);
  const [copied, setCopied] = useState(false);
  const tiles: Array<[string, string, GlyphName]> = [
    ["Sex", cap(row.sex), "user"],
    ["Age", cap(row.age_class), "calendar"],
    ["Method", cap(row.method), "flag"],
    ["WMU", row.wmu_code ?? "—", "pin"],
  ];
  return (
    <aside className="dx-card hl-detail">
      <div className="hl-cover">
        {photo ? (
          <img src={photo} alt="Harvest" />
        ) : (
          <>
            <AnimalMark species={row.species} other={row.species_other} className="hl-cover-art" />
            <span className="hl-cover-empty" aria-hidden>
              <Glyph name="camera" size={22} strokeWidth={1.8} />
              No photo on this device
            </span>
          </>
        )}
        <div className="hl-cover-text">
          <p className="hl-cover-title">{harvestAnimal(row)}</p>
          <p className="hl-cover-sub">
            {formatDate(row.harvested_at)} · {formatTime(row.harvested_at)}
          </p>
        </div>
      </div>

      <div className="hl-tag">
        <span className={row.tag_number ? "hl-tag-icon" : "hl-tag-icon hl-tag-none"}>
          <Glyph name="tag" size={18} strokeWidth={2} />
        </span>
        <span className="hl-tag-text">
          <em>Tag</em>
          <strong className={row.tag_number ? "hl-mono" : undefined}>{row.tag_number ? maskTag(row.tag_number) : "Not entered"}</strong>
        </span>
        <SyncState pending={pending} />
      </div>

      <div className="hl-tiles">
        {tiles.map(([label, value, glyph]) => (
          <div key={label} className="hl-tile-box">
            <Glyph name={glyph} size={15} strokeWidth={2} />
            <em>{label}</em>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <div className="hl-where">
        <div className="hl-where-map">
          {point ? (
            <RealMap
              className="hl-mini"
              initialCenter={point}
              initialZoom={12.5}
              interactive={false}
              attribution={false}
              overlay={overlay}
              pins={[{ id: row.id, point, kind: "harvest", title: "Harvest" }]}
            />
          ) : (
            <span className="hl-where-none">Logged without GPS</span>
          )}
        </div>
        {point && (
          <button
            type="button"
            className="hl-coords"
            onClick={() => {
              void navigator.clipboard?.writeText(`${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              });
            }}
          >
            <Glyph name="pin" size={15} strokeWidth={2} />
            {formatPoint(point)}
            <span className="hl-coords-copy">{copied ? "Copied" : <Glyph name="copy" size={14} strokeWidth={2} />}</span>
          </button>
        )}
      </div>

      <div className="hl-actions">
        <button type="button" className="dx-btn dx-btn-sm dx-btn-primary" onClick={onEdit}>
          <Glyph name="pencil" size={16} strokeWidth={2.1} />
          Edit
        </button>
        <button type="button" className="dx-btn dx-btn-sm hl-btn-danger" onClick={onDelete}>
          <Glyph name="trash" size={16} strokeWidth={2.1} />
          Delete
        </button>
      </div>
    </aside>
  );
}

function ObservationList({ rows }: { rows: ReturnType<typeof useObservations> }) {
  if (rows.length === 0) {
    return (
      <div className="hl-empty">
        <div className="hl-empty-art" aria-hidden>
          <span className="dx-tone-green">
            <Glyph name="eye" size={22} strokeWidth={2} />
          </span>
        </div>
        <p className="hl-empty-title">No sightings yet</p>
        <p className="hl-empty-sub">Animals you spot and log on your phone show up here.</p>
      </div>
    );
  }
  return (
    <>
      <div className="hl-head hl-head-obs" aria-hidden>
        <span>Animal</span>
        <span>Count</span>
        <span>Sex</span>
        <span>Age</span>
        <span>Logged</span>
      </div>
      <ol className="hl-rows">
        {rows.map((o, i) => (
          <li key={o.id} style={{ animationDelay: `${Math.min(i, 10) * 40 + 150}ms` }}>
            <div className="hl-row hl-row-obs">
              <span className="hl-animal">
                <SpeciesTile species={o.species} />
                <strong>{speciesLabel(o.species)}</strong>
              </span>
              <span>{o.count}</span>
              <span>{cap(o.sex)}</span>
              <span>{cap(o.age_class)}</span>
              <span className="hl-when">
                <strong>{formatDate(o.updated_at)}</strong>
                <em>{formatTime(o.updated_at)}</em>
              </span>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
