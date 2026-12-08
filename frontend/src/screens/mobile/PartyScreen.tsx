import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Avatar, Button, Segmented, TagHolderBadge } from "../../components/ui";
import { useToast } from "../../components/useToast";
import { initials, useAuthUser } from "../../data/auth";
import { leaveParty, refreshParty, useParty } from "../../data/party";
import { MESSAGE_TEXT, sendMessage, usePartyMessages } from "../../data/messages";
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
  { message: "deer_down" as const, icon: "m3-flag.svg", variant: "outline" as const },
  { message: "need_help" as const, icon: "m3-triangle-alert-orange.svg", variant: "soft" as const },
  { message: "heading_back" as const, icon: "m3-undo.svg", variant: "outline" as const },
  { message: "at_truck" as const, icon: "m3-truck.svg", variant: "outline" as const },
];

function QuickMessages({ onSent }: { onSent: (text: string) => void }) {
  const radio = useRadio();
  const range = usePartyRange();
  const sent = usePartyMessages();
  const connected = radio.connection === "connected";
  const nameOf = (nodeId: string) => range.members.find((m) => m.nodeId === nodeId)?.name ?? `Radio ${nodeId}`;
  return (
    <div className="mp-quick">
      <div className="mp-quick-grid">
        {quickMessages.map((q) => (
          <Button
            key={q.message}
            variant={q.variant}
            size="md"
            icon={q.icon}
            iconSize={15}
            disabled={!connected}
            onClick={() =>
              void sendMessage(q.message).then(
                () => onSent(`Sent to the party: ${MESSAGE_TEXT[q.message]}`),
                () => onSent("Couldn't send: is the radio connected?"),
              )
            }
          >
            {MESSAGE_TEXT[q.message]}
          </Button>
        ))}
      </div>
      <p className="mp-member-sub">{connected ? "Sent over the party radio to everyone in range." : "Pair your radio to send quick messages."}</p>
      {sent.length > 0 && (
        <ul className="mp-messages">
          {sent.slice(0, 6).map((m) => (
            <li key={m.id} className={m.message === "need_help" && !m.fromYou ? "mp-message-warn" : undefined}>
              <span>
                {m.fromYou ? "You" : nameOf(m.nodeId)}: {MESSAGE_TEXT[m.message]}
              </span>
              <span>{ago(Date.now() - m.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const intervals: readonly ShareInterval[] = ["30 s", "60 s", "120 s"];

function SimulatedMembers({ now }: { now: number }) {
  const range = usePartyRange();
  return (
    <div className="mp-summary">
      <div className="ms-row">
        <h2 className="mp-party-name">Simulated party</h2>
        <span className="mp-count">You hold the tag</span>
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
    </div>
  );
}

function MemberRadio({ tracked, now }: { tracked: TrackedMember | undefined; now: number }) {
  const warn = tracked?.status === "too_far" || tracked?.status === "lost";
  return <p className={`mp-member-radio${warn ? " mp-member-radio-warn" : ""}`}>{radioLine(tracked, now)}</p>;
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
        <MobileHeader kicker="MAPLEHUNT / FIELD NETWORK" title="Party & radio" />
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

  return (
    <>
      <MobileHeader
        kicker="MAPLEHUNT / FIELD NETWORK"
        title="Party & radio"
        action={{
          icon: "m3-ellipsis.svg",
          label: "Refresh party",
          onClick: () => void refreshParty().then(() => show("Party up to date"), () => show("Couldn't refresh — no signal?")),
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
            <span className="mp-interval-title">Share location</span>
            <span className="mp-interval-sub">Radio update interval</span>
          </div>
          <Segmented label="Radio update interval" variant="interval" options={intervals} value={shareInterval} onChange={setShareInterval} />
        </div>

        <QuickMessages onSent={show} />

        <Button size="md" icon="m3-qr-code.svg" block onClick={() => navigate("/party/invite")}>
          Show invite QR
        </Button>
        {you && you.role !== "tag_holder" && (
          <Button
            variant="outline"
            size="md"
            block
            onClick={() => {
              if (confirm(`Leave ${party.name}?`)) void leaveParty(party.id, you.profileId).catch(() => show("Couldn't leave — no signal?"));
            }}
          >
            Leave party
          </Button>
        )}
      </div>
      {toast}
    </>
  );
}
