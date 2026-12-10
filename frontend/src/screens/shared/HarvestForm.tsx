import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Enums } from "@maplehunt/shared";
import { Button, Field, Glyph, Segmented } from "../../components/ui";
import { db } from "../../data/db";
import { DEFAULT_CENTER, useGeo, usePlaceCheck } from "../../data/geo";
import { localDate, useActiveHunt } from "../../data/hunt";
import { useParty } from "../../data/party";
import { formatPoint, parsePointText, saveRecord, toPointText } from "../../data/records";
import type { Point } from "../../data/records";
import { BIG_GAME, SMALL_GAME, animalShortName, smallGameFor } from "../../data/animals";
import { AnimalMark } from "../../components/AnimalMark";
import { getSettings } from "../../data/settings";
import { RealMap } from "../../map/RealMap";
import "./harvest-form.css";

// Logging a harvest in four short steps, with a tag card that fills in as you go.
// Saves to the device first (works with no signal), then syncs.

const sexes = ["Male", "Female"] as const;
const ages = ["Adult", "Yearling", "Young"] as const;
const methods = ["Gun", "Bow", "Muzzleloader"] as const;
const lower = <T extends string>(s: string) => s.toLowerCase() as T;
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Ideas for "Other", shown as the hunter types. Anything can be typed.
const OTHER_IDEAS = ["Ruffed grouse", "Mallard", "Grey squirrel", "Cottontail rabbit", "Raccoon", "Wild boar", "Sharp-tailed grouse", "Woodcock"];

function timeNow(d = new Date()) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function whenLabel(date: string, time: string): string {
  const at = new Date(`${date}T${time}`);
  if (Number.isNaN(at.getTime())) return "—";
  const today = localDate();
  const day = date === today ? "Today" : at.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${day} · ${at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

interface Props {
  /** Edit this harvest instead of logging a new one. */
  editId?: string | null;
  onSaved?: (message: string) => void;
}

function Step({ n, done, title: heading, hint, children }: { n: number; done: boolean; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="hf-step" style={{ animationDelay: `${n * 60}ms` }}>
      <header className="hf-step-head">
        <span className={done ? "hf-step-n hf-step-done" : "hf-step-n"} aria-hidden>
          {done ? <Glyph name="check" size={14} strokeWidth={3} /> : n}
        </span>
        <h3 className="hf-step-title">{heading}</h3>
        {hint && <span className="hf-step-hint">{hint}</span>}
      </header>
      {children}
    </section>
  );
}

export function HarvestForm({ editId, onSaved }: Props) {
  const { position, here, overlay } = useGeo();
  const { party } = useParty();
  const hunt = useActiveHunt();

  const [species, setSpecies] = useState<Enums<"species_t">>(party?.species ?? getSettings().defaultSpecies);
  const [sex, setSex] = useState<(typeof sexes)[number]>("Male");
  const [age, setAge] = useState<(typeof ages)[number]>("Adult");
  const [method, setMethod] = useState<(typeof methods)[number]>("Gun");
  const [date, setDate] = useState(localDate());
  const [time, setTime] = useState(timeNow());
  const [point, setPoint] = useState<Point | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [other, setOther] = useState("");
  const [typing, setTyping] = useState(false);
  const [tag, setTag] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [huntDayId, setHuntDayId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const loadedEdit = useRef<string | null>(null);

  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => (photoUrl ? URL.revokeObjectURL(photoUrl) : undefined), [photoUrl]);

  // Editing: load the record once.
  useEffect(() => {
    if (!editId || loadedEdit.current === editId) return;
    loadedEdit.current = editId;
    void db.harvest_records.get(editId).then((r) => {
      if (!r) return;
      const at = new Date(r.harvested_at);
      setSpecies(r.species);
      setOther(r.species_other ?? "");
      setSex(title(r.sex) as (typeof sexes)[number]);
      setAge(title(r.age_class) as (typeof ages)[number]);
      setMethod(title(r.method) as (typeof methods)[number]);
      setDate(localDate(at));
      setTime(timeNow(at));
      setPoint(parsePointText(r.location));
      setTag(r.tag_number ?? "");
      setHuntDayId(r.hunt_day_id);
    });
  }, [editId]);

  // New harvest: take the GPS fix as it arrives (until the user saves).
  useEffect(() => {
    if (editId || !position) return;
    setPoint({ lat: position.lat, lon: position.lon });
    setAccuracy(position.accuracy);
  }, [editId, position?.lat, position?.lon]);

  const check = usePlaceCheck(point);
  const wmuCode = check?.wmuCode ?? (editId ? null : here?.wmuCode) ?? null;
  const isOther = species === "other";
  const smallGame = isOther && !typing ? smallGameFor(other) : undefined;
  const otherOn = isOther && !smallGame;
  const speciesName = isOther ? other.trim() || "animal" : animalShortName(species);
  const headline = `${age} ${sex.toLowerCase()} ${speciesName.toLowerCase()}`;
  const place = check?.land.area?.name ?? (check ? (check.land.status === "crown" ? "Crown land" : "Unknown land") : point ? "Spot saved" : "Finding you…");

  const steps: boolean[] = [!isOther || other.trim().length > 0, Boolean(date && time), Boolean(point), Boolean(tag.trim() || photo)];
  const filled = steps.filter(Boolean).length;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const harvestedAt = new Date(`${date}T${time}`);
      const saved = await saveRecord("harvest_records", {
        ...(editId ? { id: editId } : {}),
        hunt_day_id: editId ? huntDayId : (hunt?.huntDayId ?? null),
        species,
        species_other: isOther ? other.trim() : null,
        sex: lower<Enums<"sex_t">>(sex),
        age_class: lower<Enums<"age_class_t">>(age),
        method: lower<Enums<"method_t">>(method),
        harvested_at: harvestedAt.toISOString(),
        location: point ? toPointText(point) : null,
        wmu_code: wmuCode,
        tag_number: tag.trim() || null,
        photo_path: null,
      });
      if (photo) await db.photos.put({ id: saved.id, blob: photo });
      // A short moment to enjoy it before the form closes or resets.
      setDone(true);
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      await new Promise((r) => setTimeout(r, reduced ? 0 : 1100));
      setDone(false);
      onSaved?.(navigator.onLine ? "Harvest saved" : "Saved. It'll sync when you have signal.");
      if (!editId) {
        setTag("");
        setPhoto(null);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="hf" onSubmit={handleSubmit}>
      {/* The tag card: a live summary of what's being logged. */}
      <aside className="hf-ticket" aria-live="polite">
        <svg className="hf-ticket-lines" viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <g fill="none" stroke="#fff" strokeOpacity="0.12" strokeWidth="1.2">
            <ellipse cx="240" cy="40" rx="40" ry="26" />
            <ellipse cx="240" cy="40" rx="72" ry="48" />
            <ellipse cx="240" cy="40" rx="106" ry="72" />
            <path d="M-10 170 C 60 140, 120 200, 200 165 S 290 140, 320 160" />
          </g>
        </svg>
        <AnimalMark key={`${species}-${smallGame?.key ?? ""}`} species={species} other={other} className="hf-ticket-art" />
        <p className="hf-ticket-kicker">{editId ? "Editing harvest" : "New harvest"}</p>
        <p className="hf-ticket-title" key={headline}>
          {headline}
        </p>
        <dl className="hf-ticket-rows">
          <div>
            <dt>Method</dt>
            <dd key={method}>{method}</dd>
          </div>
          <div>
            <dt>When</dt>
            <dd>{whenLabel(date, time)}</dd>
          </div>
          <div>
            <dt>WMU</dt>
            <dd>{wmuCode ?? "—"}</dd>
          </div>
          <div>
            <dt>Tag</dt>
            <dd className={tag.trim() ? "hf-mono" : undefined}>{tag.trim() || "Not yet"}</dd>
          </div>
        </dl>
        {photoUrl && <img className="hf-ticket-photo" src={photoUrl} alt="Your harvest photo" />}
        <div className="hf-ticket-progress">
          <span className="hf-ticket-bar">
            <span style={{ width: `${(filled / steps.length) * 100}%` }} />
          </span>
          <span>
            {filled} of {steps.length} done
          </span>
        </div>
      </aside>

      <Step n={1} done={steps[0] === true} title="The animal">
        <p className="hf-kind">Big game</p>
        <div className="hf-species-grid" role="radiogroup" aria-label="Big game">
          {BIG_GAME.map((value, i) => {
            const on = value === species;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={on}
                className={on ? "hf-sp hf-sp-on" : "hf-sp"}
                style={{ animationDelay: `${120 + i * 40}ms` }}
                onClick={() => {
                  setSpecies(value);
                  setTyping(false);
                }}
              >
                <AnimalMark species={value} className="hf-sp-art" />
                <span className="hf-sp-name">{animalShortName(value)}</span>
              </button>
            );
          })}
        </div>
        <p className="hf-kind">Small game and more</p>
        <div className="hf-species-grid hf-species-small" role="radiogroup" aria-label="Small game and more">
          {SMALL_GAME.map((g, i) => {
            const on = smallGame?.key === g.key;
            return (
              <button
                key={g.key}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={g.name}
                title={g.name}
                className={on ? "hf-sp hf-sp-on" : "hf-sp"}
                style={{ animationDelay: `${360 + i * 40}ms` }}
                onClick={() => {
                  setSpecies("other");
                  setOther(g.name);
                  setTyping(false);
                }}
              >
                <AnimalMark species="other" other={g.name} className="hf-sp-art" />
                <span className="hf-sp-name">{g.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            role="radio"
            aria-checked={otherOn}
            aria-label="Other: type the animal"
            className={otherOn ? "hf-sp hf-sp-on" : "hf-sp"}
            style={{ animationDelay: "520ms" }}
            onClick={() => {
              setSpecies("other");
              if (smallGame) setOther("");
              setTyping(true);
            }}
          >
            <span className="hf-sp-art hf-sp-type" aria-hidden>
              <Glyph name="pencil" size={20} strokeWidth={2} />
            </span>
            <span className="hf-sp-name">Other</span>
          </button>
        </div>
        {otherOn && (
          <label className="hf-other">
            <span className="field-label">What animal?</span>
            <span className="hf-other-control">
              <Glyph name="pencil" size={18} strokeWidth={2} />
              <input
                autoFocus
                required
                maxLength={40}
                list="hf-other-ideas"
                value={other}
                onChange={(e) => setOther(e.target.value)}
                placeholder="Type the animal, e.g. Ruffed grouse"
                autoComplete="off"
              />
            </span>
            <datalist id="hf-other-ideas">
              {OTHER_IDEAS.map((idea) => (
                <option key={idea} value={idea} />
              ))}
            </datalist>
          </label>
        )}
        <div className="hf-pair">
          <div className="hf-group">
            <span className="field-label">Sex</span>
            <Segmented label="Sex" options={sexes} value={sex} onChange={setSex} />
          </div>
          <div className="hf-group hf-grow">
            <span className="field-label">Age</span>
            <Segmented label="Age" options={ages} value={age} onChange={setAge} />
          </div>
        </div>
      </Step>

      <Step n={2} done={steps[1] === true} title="How and when">
        <div className="hf-group">
          <span className="field-label">Method</span>
          <Segmented label="Method" options={methods} value={method} onChange={setMethod} />
        </div>
        <div className="hf-pair hf-even">
          <Field label="Date" glyph="calendar">
            <input type="date" required value={date} max={localDate()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Time" glyph="clock">
            <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
      </Step>

      <Step
        n={3}
        done={steps[2] === true}
        title="Where"
        hint={point && !editId ? "From GPS" : undefined}
      >
        <div className="hf-where">
          <div className="hf-mini-map">
            {point ? (
              <RealMap
                key={`${point.lat.toFixed(4)},${point.lon.toFixed(4)}`}
                initialCenter={point}
                initialZoom={13}
                interactive={false}
                attribution={false}
                overlay={overlay}
                pins={[{ id: "here", point, kind: "harvest", title: "Harvest location" }]}
              />
            ) : (
              <RealMap initialCenter={DEFAULT_CENTER} initialZoom={6} interactive={false} attribution={false} />
            )}
            {!point && (
              <span className="hf-finding" aria-hidden>
                <span />
              </span>
            )}
          </div>
          <div className="hf-position">
            <span className="hf-place">
              <Glyph name="pin" size={16} strokeWidth={2.1} className="hf-place-pin" />
              {place}
            </span>
            <span className="hf-coords">{point ? formatPoint(point) : "We'll add it once GPS finds you"}</span>
            <span className="hf-where-meta">
              {wmuCode && (
                <span className="hf-ok">
                  <Glyph name="check" size={13} strokeWidth={2.8} />
                  WMU {wmuCode}
                </span>
              )}
              {accuracy !== null && !editId && <span>±{Math.round(accuracy)} m</span>}
              {editId && position && (
                <button type="button" className="hf-link" onClick={() => setPoint({ lat: position.lat, lon: position.lon })}>
                  Use my GPS
                </button>
              )}
            </span>
          </div>
        </div>
      </Step>

      <Step n={4} done={steps[3] === true} title="Tag and photo" hint="Both optional">
        <Field label="Tag number" glyph="tag">
          <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="As printed on your tag" autoComplete="off" />
        </Field>
        {photoUrl ? (
          <div className="hf-photo-done">
            <img src={photoUrl} alt="" />
            <span className="hf-photo-text">
              <span>Photo added</span>
              <span className="hf-photo-optional">{photo?.name}</span>
            </span>
            <button type="button" className="hf-link" onClick={() => photoInput.current?.click()}>
              Change
            </button>
            <button type="button" className="hf-link hf-link-muted" onClick={() => setPhoto(null)}>
              Remove
            </button>
          </div>
        ) : (
          <button type="button" className="hf-photo" onClick={() => photoInput.current?.click()}>
            <span className="hf-photo-icon">
              <Glyph name="camera" size={21} strokeWidth={2} />
            </span>
            <span className="hf-photo-text">
              <span>Add a photo</span>
              <span className="hf-photo-optional">Handy for your records and the tag check</span>
            </span>
            <Glyph name="plus" size={18} strokeWidth={2.2} className="hf-photo-chevron" />
          </button>
        )}
        <input ref={photoInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
      </Step>

      <div className="hf-save">
        <Button type="submit" glyph="check" block disabled={busy}>
          {editId ? "Save changes" : "Save harvest"}
        </Button>
        <p className="hf-offline">
          <Glyph name="shield" size={14} strokeWidth={2.1} />
          Works offline. Syncs when you have signal.
        </p>
      </div>

      {done &&
        createPortal(
        <div className="hf-done" role="status">
          <span className="hf-done-badge">
            <svg viewBox="0 0 52 52" aria-hidden>
              <circle cx="26" cy="26" r="23" />
              <path d="m15 27 7.5 7.5L37.5 19" />
            </svg>
          </span>
          <p className="hf-done-title">{editId ? "Changes saved" : "Harvest logged"}</p>
          <p className="hf-done-sub">{headline}</p>
        </div>,
          document.body,
        )}
    </form>
  );
}
