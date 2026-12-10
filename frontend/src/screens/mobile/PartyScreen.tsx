import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router";
import { TEXT_MAX_BYTES, textBytes } from "@maplehunt/radio";
import { Avatar, Button, Glyph, Segmented, TagHolderBadge } from "../../components/ui";
import { useToast } from "../../components/useToast";
import { initials, useAuthUser } from "../../data/auth";
import { leaveLabel, leaveOrEndParty, refreshParty, useParty } from "../../data/party";
import { MESSAGE_TEXT, sendMessage, sendText, usePartyMessages } from "../../data/messages";
import { ago, radioLine, usePartyRange } from "../../data/partyRange";
import { useRadio } from "../../data/radio";
import { useSimulation } from "../../data/simulation";
import type { TrackedMember } from "../../data/partyRange";
import { speciesLabel } from "../../data/useRecords";
import { MobileHeader } from "../../layout/MobileShell";
import { useAppState } from "../../state/AppState";
import type { ShareInterval } from "../../state/AppState";
import { PartySetup, formatJoined, memberTone } from "../shared/party";
import { RadioCard } from "./RadioCard";
import "./mobile-screens.css";

// Figma "03 Party & Radio" with the real party. Quick messages (S2) go over the party radio.

const quickMessages = [
  { message: "deer_down" as const, glyph: "flag" as const, tone: "orange" },
  { message: "need_help" as const, glyph: "alert" as const, tone: "red" },
  { message: "heading_back" as const, glyph: "undo" as const, tone: "blue" },
  { message: "at_truck" as const, glyph: "truck" as const, tone: "green" },
];

/** Party chat over the radio: typed messages, newest at the bottom. */
function PartyChat({ onSent }: { onSent: (text: string) => void }) {
  const radio = useRadio();
  const range = usePartyRange();
  const all = usePartyMessages();
  const connected = radio.connection === "connected";
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const logRef = useRef<HTMLOListElement>(null);
  const nameOf = (nodeId: string) => range.members.find((m) => m.nodeId === nodeId)?.name ?? `Radio ${nodeId}`;
  const shown = all.slice(0, 30).reverse();
  const bytes = textBytes(draft);
  const tooLong = bytes > TEXT_MAX_BYTES;

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [shown.length, all[0]?.id]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim() || tooLong || sending) return;
    setSending(true);
    void sendText(draft)
      .then(
        () => setDraft(""),
        (err: unknown) => onSent(err instanceof RangeError ? err.message : "Didn't send. Is the radio connected?"),
      )
      .finally(() => setSending(false));
  }

  return (
    <div className="mp-chat">
      {shown.length > 0 ? (
        <ol className="mp-chat-log" ref={logRef} aria-label="Party messages" aria-live="polite">
          {shown.map((m) => (
            <li
              key={m.id}
              className={`mp-chat-msg${m.fromYou ? " mp-chat-mine" : ""}${m.message === "need_help" && !m.fromYou ? " mp-chat-warn" : ""}${m.message ? " mp-chat-quick" : ""}`}
            >
              {!m.fromYou && <span className="mp-chat-who">{nameOf(m.nodeId)}</span>}
              <span className="mp-chat-text">{m.text}</span>
              <span className="mp-chat-meta">
                {ago(Date.now() - m.at)}
                {!m.fromYou && m.hops > 1 ? ` · via ${m.hops - 1} relay${m.hops > 2 ? "s" : ""}` : ""}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mp-chat-empty">No messages yet. They go over the radio, so they work with no cell signal.</p>
      )}
      <form className="mp-chat-form" onSubmit={submit}>
        <input
          className="mp-chat-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={connected ? "Message your party…" : "Pair your radio to chat"}
          aria-label="Message to your party"
          disabled={!connected}
          enterKeyHint="send"
        />
        <button type="submit" className="mp-chat-send" disabled={!connected || !draft.trim() || tooLong || sending} aria-label="Send message">
          <Glyph name="send" size={18} strokeWidth={2.1} />
        </button>
      </form>
      {bytes > TEXT_MAX_BYTES - 40 && (
        <p className={`mp-chat-count${tooLong ? " mp-chat-count-over" : ""}`}>
          {tooLong ? `Too long for one radio packet (${bytes}/${TEXT_MAX_BYTES})` : `${TEXT_MAX_BYTES - bytes} left`}
        </p>
      )}
    </div>
  );
}

export function QuickMessages({ onSent }: { onSent: (text: string) => void }) {
  const radio = useRadio();
  const connected = radio.connection === "connected";
  return (
    <div className="mp-quick">
      <div className="mp-quick-grid">
        {quickMessages.map((q) => (
          <button
            key={q.message}
            type="button"
            className={`mp-quick-tile mp-quick-${q.tone}`}
            disabled={!connected}
            onClick={() =>
              void sendMessage(q.message).then(
                () => onSent(`Sent to the party: ${MESSAGE_TEXT[q.message]}`),
                () => onSent("Didn't send. Is the radio connected?"),
              )
            }
          >
            <span className="mp-quick-icon">
              <Glyph name={q.glyph} size={20} strokeWidth={2.1} />
            </span>
            {MESSAGE_TEXT[q.message]}
          </button>
        ))}
      </div>
      <p className="mp-member-sub">{connected ? "Goes out to everyone in radio range." : "Pair your radio to send these."}</p>
      <PartyChat onSent={onSent} />
    </div>
  );
}

const intervals: readonly ShareInterval[] = ["30 s", "60 s", "120 s"];

export function SimulatedMembers({ now }: { now: number }) {
  const range = usePartyRange();
  return (
    <>
      <div className="mp-summary">
        <div className="ms-row">
          <h2 className="mp-party-name">Demo party</h2>
          <span className="mp-count">You're the tag holder</span>
        </div>
        <p className="mp-sub">Two pretend hunters walking near you.</p>
      </div>
      <ul className="mp-members" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {range.members
          .filter((m) => !m.isYou)
          .map((m) => (
            <li key={m.nodeId} className="mp-member">
              <Avatar initials={initials(m.name)} tone="neutral" />
              <div className="mp-member-details">
                <span className="mp-member-name">{m.name}</span>
                <MemberRadio tracked={m} now={now} />
              </div>
            </li>
          ))}
      </ul>
    </>
  );
}

function MemberRadio({ tracked, now }: { tracked: TrackedMember | undefined; now: number }) {
  const warn = tracked?.status === "too_far" || tracked?.status === "lost";
  const quiet = !tracked || tracked.lastHeardAt === null;
  return <p className={`mp-member-radio${warn ? " mp-member-radio-warn" : quiet ? " mp-member-radio-quiet" : ""}`}>{radioLine(tracked, now)}</p>;
}

export function PartyScreen() {
  const navigate = useNavigate();
  const user = useAuthUser();
  const { party, loading } = useParty();
  const { shareInterval, setShareInterval } = useAppState();
  const { show, toast } = useToast();
  const range = usePartyRange();
  const sim = useSimulation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);

  if (!party) {
    return (
      <>
        <MobileHeader kicker="Your crew" title="Party & radio" />
        <div className="m-body mp">
          <RadioCard />
          {sim.active && <SimulatedMembers now={now} />}
          {loading ? <p className="mp-sub">Loading your party…</p> : <PartySetup />}
        </div>
      </>
    );
  }

  const tagHolder = party.members.find((m) => m.role === "tag_holder");
  const you = party.members.find((m) => m.profileId === user?.id);
  const leave = leaveLabel(party, user?.id);

  return (
    <>
      <MobileHeader
        kicker="Your crew"
        title="Party & radio"
        action={{
          glyph: "refresh",
          label: "Refresh party",
          onClick: () => void refreshParty().then(() => show("All up to date"), () => show("No signal. Try again in range.")),
        }}
      />
      <div className="m-body mp">
        <RadioCard />
        {sim.active && <SimulatedMembers now={now} />}

        <div className="mp-summary">
          <div className="ms-row">
            <h2 className="mp-party-name">{party.name}</h2>
            <span className="mp-count">
              {party.members.length} member{party.members.length === 1 ? "" : "s"}
            </span>
          </div>
          <p className="mp-sub">
            {speciesLabel(party.species)}
            {party.wmuCode ? ` · WMU ${party.wmuCode}` : ""} · {party.seasonYear} season
          </p>
          <p className="mp-tagholder">Tag holder: {tagHolder?.name ?? "—"}</p>
          {range.notTracking && <p className="mp-sub">{range.notTracking}</p>}
        </div>

        <ul className="mp-members" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {party.members.map((m, i) => (
            <li key={m.profileId} className="mp-member">
              <Avatar initials={initials(m.name)} tone={memberTone(m, i, user?.id)} />
              <div className="mp-member-details">
                <div className="ms-row">
                  <span className="mp-member-name">
                    {m.name}
                    {m.profileId === user?.id && " (you)"}
                  </span>
                  {m.role === "tag_holder" && <TagHolderBadge />}
                </div>
                <p className="mp-member-sub">
                  {m.role === "tag_holder" ? "Tag holder" : "Member"} · joined {formatJoined(m.joinedAt)}
                </p>
                {!range.notTracking && !sim.active && (
                  <MemberRadio tracked={range.members.find((t) => (m.profileId === user?.id ? t.isYou : t.nodeId === m.meshNodeId))} now={now} />
                )}
              </div>
            </li>
          ))}
        </ul>

        <div className="mp-interval">
          <div className="mp-interval-label">
            <span className="mp-interval-title">Share my spot every</span>
            <span className="mp-interval-sub">Shorter uses more battery</span>
          </div>
          <Segmented label="Radio update interval" variant="interval" options={intervals} value={shareInterval} onChange={setShareInterval} />
        </div>

        <QuickMessages onSent={show} />

        <Button glyph="qr" block onClick={() => navigate("/party/invite")}>
          Show invite QR
        </Button>
        {you && leave && (
          <Button
            variant="outline"
            size="md"
            block
            onClick={() => {
              if (confirm(leave.confirm))
                void leaveOrEndParty(party, you.profileId).then(
                  () => show(leave.label === "End party" ? "Party ended" : "You left the party"),
                  () => show("No signal. Try again in range."),
                );
            }}
          >
            {leave.label}
          </Button>
        )}
      </div>
      {toast}
    </>
  );
}
