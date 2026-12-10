import { useMemo } from "react";
import { useNavigate } from "react-router";
import { Avatar, Glyph } from "../../components/ui";
import type { GlyphName } from "../../components/ui";
import { initials, useAuthUser } from "../../data/auth";
import { DEFAULT_CENTER, useGeo } from "../../data/geo";
import { useParty } from "../../data/party";
import { useRadio } from "../../data/radio";
import { parsePointText } from "../../data/records";
import { useSyncStatus } from "../../data/sync";
import { formatDate, formatDay, relativeTime, speciesLabel, useHarvests, useHuntDays, useObservations } from "../../data/useRecords";
import { RealMap } from "../../map/RealMap";
import type { MapPin } from "../../map/RealMap";
import { usePackStatus } from "../../map/mapPack";
import { useSavedAreas } from "../../map/offlineArea";
import { memberTone } from "../shared/party";
import { HeroLines, useCountUp } from "./heroParts";
import { harvestAnimal } from "../../data/animals";
import "./dashboard.css";

// The season at a glance: how ready you are for the next trip, your numbers, your area, your party and what happened lately.

function greeting(hour = new Date().getHours()): string {
  if (hour < 5) return "Up early";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function Stat({ label, value, glyph, tone, decimals = 0, hint }: { label: string; value: number; glyph: GlyphName; tone: string; decimals?: number; hint: string }) {
  const shown = useCountUp(value);
  return (
    <div className={`dx-card dx-stat dx-tone-${tone}`}>
      <span className="dx-stat-icon">
        <Glyph name={glyph} size={20} strokeWidth={2.1} />
      </span>
      <p className="dx-stat-value">{shown.toFixed(decimals)}</p>
      <p className="dx-stat-label">{label}</p>
      <p className="dx-stat-hint">{hint}</p>
    </div>
  );
}

function ReadyRing({ done, total }: { done: number; total: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <svg className="dx-ring" width="76" height="76" viewBox="0 0 76 76" aria-hidden>
      <circle cx="38" cy="38" r={r} className="dx-ring-track" />
      <circle cx="38" cy="38" r={r} className="dx-ring-fill" strokeDasharray={c} style={{ strokeDashoffset: c * (1 - done / total) }} />
      <text x="38" y="43" textAnchor="middle" className="dx-ring-text">
        {done}/{total}
      </text>
    </svg>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const user = useAuthUser();
  const { party } = useParty();
  const { overlay, position, here } = useGeo();
  const radio = useRadio();
  const sync = useSyncStatus();
  const pack = usePackStatus();
  const harvests = useHarvests();
  const observations = useObservations();
  const days = useHuntDays();
  const areas = useSavedAreas();
  const year = new Date().getFullYear();

  const seasonDays = days.filter((d) => d.hunt_date.startsWith(String(year)));
  const seasonHarvests = harvests.filter((h) => new Date(h.harvested_at).getFullYear() === year);
  const hours = Math.round(seasonDays.reduce((sum, d) => sum + (d.hours ?? 0), 0) * 10) / 10;
  const firstName = (user?.name ?? "hunter").split(" ")[0];

  const you = party?.members.find((m) => m.profileId === user?.id);
  const ready = [
    { label: "Offline map saved", done: pack.state === "ready" || areas.length > 0, to: "/map-packs" },
    { label: "In a party", done: !!party, to: "/party" },
    { label: "Radio paired", done: radio.connection === "connected" || !!you?.meshNodeId, to: "/party" },
    { label: "Everything synced", done: sync.pending === 0 && !sync.error, to: "/settings" },
  ];
  const readyCount = ready.filter((r) => r.done).length;

  const activity = useMemo(() => {
    const items = [
      ...harvests.map((h) => ({
        key: h.id,
        glyph: "tag" as GlyphName,
        tone: "orange",
        title: `${harvestAnimal(h)} harvested`,
        detail: [h.sex, h.age_class, h.wmu_code ? `WMU ${h.wmu_code}` : null].filter(Boolean).join(" · "),
        at: h.updated_at,
      })),
      ...observations.map((o) => ({ key: o.id, glyph: "eye" as GlyphName, tone: "green", title: `Saw ${o.count} ${o.species}`, detail: "Sighting", at: o.updated_at })),
      ...days.map((d) => ({
        key: d.id,
        glyph: "calendar" as GlyphName,
        tone: "blue",
        title: d.hours ? "Hunt finished" : "Hunt started",
        detail: `${formatDay(d.hunt_date)}${d.hours ? ` · ${d.hours} h out` : ""}${d.wmu_code ? ` · WMU ${d.wmu_code}` : ""}`,
        at: d.updated_at,
      })),
    ];
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  }, [harvests, observations, days]);

  const pins = useMemo<MapPin[]>(
    () =>
      harvests.flatMap((h) => {
        const p = parsePointText(h.location);
        return p ? [{ id: h.id, point: p, kind: "harvest" as const, title: harvestAnimal(h) }] : [];
      }),
    [harvests],
  );
  const center = pins[0]?.point ?? position ?? (overlay ? { lon: overlay.center[0], lat: overlay.center[1] } : DEFAULT_CENTER);
  const wmu = here?.wmuCode ?? party?.wmuCode ?? overlay?.wmu.features[0]?.properties.wmuCode;
  const tagHolder = party?.members.find((m) => m.role === "tag_holder");

  return (
    <div className="dx">
      <section className="dx-hero">
        <HeroLines />
        <div className="dx-hero-text">
          <p className="dx-hero-kicker">
            Ontario · {year} season{wmu ? ` · WMU ${wmu}` : ""}
          </p>
          <h1 className="dx-hero-title">
            {greeting()}, {firstName}
          </h1>
          <p className="dx-hero-sub">
            {seasonDays.length === 0 ? "No days out yet this season. Let's plan the first one." : `${seasonDays.length} day${seasonDays.length === 1 ? "" : "s"} out so far. Here's where things stand.`}
          </p>
          <div className="dx-hero-actions">
            <button type="button" className="dx-btn dx-btn-primary" onClick={() => navigate("/map")}>
              <Glyph name="map" size={18} strokeWidth={2.1} />
              Plan on the map
            </button>
            <button type="button" className="dx-btn dx-btn-glass" onClick={() => navigate("/log")}>
              <Glyph name="plus" size={18} strokeWidth={2.3} />
              Log a harvest
            </button>
          </div>
        </div>

        <div className="dx-ready">
          <div className="dx-ready-head">
            <ReadyRing done={readyCount} total={ready.length} />
            <div>
              <p className="dx-ready-title">{readyCount === ready.length ? "Ready for the field" : "Before you head out"}</p>
              <p className="dx-ready-sub">{readyCount === ready.length ? "All set. Good hunting." : `${ready.length - readyCount} thing${ready.length - readyCount === 1 ? "" : "s"} left to do`}</p>
            </div>
          </div>
          <ul className="dx-ready-list">
            {ready.map((r) => (
              <li key={r.label}>
                <button type="button" className={r.done ? "dx-ready-item dx-ready-done" : "dx-ready-item"} onClick={() => navigate(r.to)}>
                  <span className="dx-ready-check">{r.done && <Glyph name="check" size={13} strokeWidth={3} />}</span>
                  {r.label}
                  {!r.done && <Glyph name="chevronRight" size={15} className="dx-ready-go" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="dx-stats">
        <Stat label="Days out" value={seasonDays.length} glyph="calendar" tone="blue" hint="This season" />
        <Stat label="Harvests" value={seasonHarvests.length} glyph="tag" tone="orange" hint={seasonHarvests[0] ? `Last ${formatDate(seasonHarvests[0].harvested_at)}` : "None yet"} />
        <Stat label="Sightings" value={observations.length} glyph="eye" tone="green" hint="Animals you've logged" />
        <Stat label="Hours hunted" value={hours} decimals={hours % 1 ? 1 : 0} glyph="clock" tone="purple" hint="Time in the field" />
      </div>

      <div className="dx-grid">
        <section className="dx-card dx-map">
          <RealMap className="dx-map-canvas" initialCenter={center} initialZoom={pins.length || overlay ? 11 : 6} interactive={false} overlay={overlay} pins={pins} attribution={false} />
          <div className="dx-map-shade" />
          <div className="dx-map-top">
            <span className="dx-map-chip">
              <Glyph name="pin" size={15} strokeWidth={2.2} />
              {wmu ? `WMU ${wmu}` : "Your area"}
            </span>
          </div>
          <div className="dx-map-bottom">
            <div>
              <p className="dx-map-title">Your hunting area</p>
              <p className="dx-map-sub">{pins.length ? `${pins.length} harvest${pins.length === 1 ? "" : "s"} marked` : "Crown land and WMU lines"}</p>
            </div>
            <button type="button" className="dx-btn dx-btn-light" onClick={() => navigate("/map")}>
              Open map
              <Glyph name="arrowUpLeft" size={16} strokeWidth={2.2} className="dx-flip" />
            </button>
          </div>
        </section>

        <section className="dx-card dx-party">
          <div className="dx-card-head">
            <h2 className="dx-card-title">Party</h2>
            <button type="button" className="dx-link" onClick={() => navigate("/party")}>
              {party ? "Manage" : "Set up"}
            </button>
          </div>
          {party ? (
            <>
              <div className="dx-party-name">
                <p>{party.name}</p>
                <span>
                  {speciesLabel(party.species)}
                  {party.wmuCode ? ` · WMU ${party.wmuCode}` : ""}
                </span>
              </div>
              <div className="dx-avatars">
                {party.members.slice(0, 5).map((m, i) => (
                  <Avatar key={m.profileId} initials={initials(m.name)} tone={memberTone(m, i, user?.id)} size={40} fontSize={13} />
                ))}
                {party.members.length > 5 && <span className="dx-avatar-more">+{party.members.length - 5}</span>}
              </div>
              <ul className="dx-members">
                {party.members.slice(0, 4).map((m) => (
                  <li key={m.profileId}>
                    <span className="dx-member-name">
                      {m.name}
                      {m.profileId === user?.id && <em> (you)</em>}
                    </span>
                    <span className={m.role === "tag_holder" ? "dx-role dx-role-tag" : "dx-role"}>{m.role === "tag_holder" ? "Tag holder" : "Member"}</span>
                  </li>
                ))}
              </ul>
              <p className="dx-foot">Tag holder: {tagHolder?.name ?? "—"}</p>
            </>
          ) : (
            <div className="dx-party-empty">
              <span className="dx-party-empty-icon">
                <Glyph name="party" size={26} strokeWidth={2} />
              </span>
              <p className="dx-party-empty-title">Hunting with others?</p>
              <p className="dx-foot">Start a party and your crew joins with a code. Everyone stays within 5 km.</p>
              <button type="button" className="dx-btn dx-btn-primary dx-btn-sm" onClick={() => navigate("/party")}>
                Start a party
              </button>
            </div>
          )}
        </section>

        <section className="dx-card dx-activity">
          <div className="dx-card-head">
            <h2 className="dx-card-title">Recent activity</h2>
            <button type="button" className="dx-link" onClick={() => navigate("/log")}>
              See all
            </button>
          </div>
          {activity.length === 0 ? (
            <div className="dx-ghost">
              <ol className="dx-ghost-list" aria-hidden>
                {["orange", "green", "blue"].map((tone) => (
                  <li key={tone}>
                    <span className={`dx-tl-icon dx-tone-${tone}`} />
                    <span className="dx-ghost-lines">
                      <span />
                      <span />
                    </span>
                  </li>
                ))}
              </ol>
              <p className="dx-foot">Nothing yet. Harvests, sightings and hunts from your phone land here once they sync.</p>
            </div>
          ) : (
            <ol className="dx-timeline">
              {activity.map((a) => (
                <li key={a.key}>
                  <span className={`dx-tl-icon dx-tone-${a.tone}`}>
                    <Glyph name={a.glyph} size={16} strokeWidth={2.2} />
                  </span>
                  <div className="dx-tl-text">
                    <p className="dx-tl-title">{a.title}</p>
                    <p className="dx-tl-detail">{a.detail}</p>
                  </div>
                  <span className="dx-tl-time">{relativeTime(a.at)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="dx-card dx-offline">
          <span className="dx-offline-icon">
            <Glyph name="layers" size={22} strokeWidth={2} />
          </span>
          <p className="dx-offline-title">{pack.state === "ready" || areas.length ? "Maps saved for offline" : "Save maps before you go"}</p>
          <p className="dx-offline-sub">
            {pack.state === "ready"
              ? `Hunt-area map saved ${formatDate(pack.pack.savedAt)}`
              : areas[0]
                ? `${areas.length} area${areas.length === 1 ? "" : "s"} · latest ${areas[0].name}`
                : "No signal in the bush? Save your area so the map still works."}
          </p>
          <button type="button" className="dx-btn dx-btn-light dx-btn-sm" onClick={() => navigate("/map-packs")}>
            {pack.state === "ready" || areas.length ? "Manage maps" : "Save a map"}
          </button>
        </section>
      </div>
    </div>
  );
}
