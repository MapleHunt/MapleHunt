import { useEffect, useState } from "react";
import { Avatar, Glyph, Segmented } from "../../components/ui";
import type { GlyphName } from "../../components/ui";
import { useToast } from "../../components/useToast";
import { initials, useAuthUser } from "../../data/auth";
import { joinLink, leaveLabel, leaveOrEndParty, removeMember, rotateJoinCode, useParty } from "../../data/party";
import { useInviteKey } from "../../data/partyKey";
import { DEFAULT_CENTER, useGeo } from "../../data/geo";
import { startSimulation, stopSimulation, useSimulation } from "../../data/simulation";
import { useTagHolderNode } from "../../data/partyRange";
import { speciesLabel } from "../../data/useRecords";
import { useAppState } from "../../state/AppState";
import type { ShareInterval } from "../../state/AppState";
import { copyText } from "../mobile/PartyInviteScreen";
import { PartySetup, formatJoined, memberTone, useJoinQr } from "../shared/party";
import { QuickMessages, SimulatedMembers } from "../mobile/PartyScreen";
import { RadioCard } from "../mobile/RadioCard";
import { HeroFigure, HeroLines } from "./heroParts";
import "../shared/party.css";
import "../mobile/mobile-screens.css";
import "./desktop-screens.css";
import "./dashboard.css";
import "./pages.css";

// Party on desktop: who's in, how to invite more, the radio and the party's settings.

/** Radio, demo party and quick messages: the phone's Party controls, in a desktop card. */
function RadioPanel({ onSent, wide = false }: { onSent: (text: string) => void; wide?: boolean }) {
  const sim = useSimulation();
  const { position } = useGeo();
  const { shareInterval } = useAppState();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);
  return (
    <section className={wide ? "dx-card dp-radio px-card px-radio-wide" : "dx-card dp-radio px-card"}>
      <div className="dx-card-head">
        <h3 className="dx-card-title">Radio</h3>
        {sim.active ? (
          <button type="button" className="dx-link" onClick={stopSimulation}>
            End demo
          </button>
        ) : (
          <button type="button" className="dx-link" onClick={() => void startSimulation(position ?? DEFAULT_CENTER, Number.parseInt(shareInterval, 10) * 1000)}>
            Try a demo party
          </button>
        )}
      </div>
      <div className="px-radio-body">
        <div className="px-radio-part">
          <RadioCard />
          {sim.active && <SimulatedMembers now={now} />}
        </div>
        <div className="px-radio-part">
          <p className="px-label">Messages</p>
          <QuickMessages onSent={onSent} />
        </div>
      </div>
    </section>
  );
}

const RULES: Array<[GlyphName, string, string]> = [
  ["tag", "One tag holder", "They fill the tag. Everyone else helps."],
  ["locate", "Within 5 km", "Every hunter stays close to the tag holder."],
  ["pin", "Same WMU", "The whole party hunts in one unit."],
];

const intervals: readonly ShareInterval[] = ["30 s", "60 s", "120 s"];

export function PartyPage() {
  const user = useAuthUser();
  const { party, loading } = useParty();
  const { shareInterval, setShareInterval } = useAppState();
  const inviteKey = useInviteKey(party?.id, !!party && party.tagHolderId === user?.id);
  const tagNode = useTagHolderNode(party, user?.id);
  const qr = useJoinQr(party?.joinCode, inviteKey, tagNode);
  const { show, toast } = useToast();

  if (!party) {
    return (
      <div className="dx">
        <section className="dx-hero">
          <HeroLines />
          <div className="dx-hero-text">
            <p className="dx-hero-kicker">Hunt together</p>
            <h1 className="dx-hero-title">Your party</h1>
            <p className="dx-hero-sub">Party hunting lets one tag holder fill a tag for the group. Join a friend's party or start your own.</p>
          </div>
          <div className="dx-ready px-rules">
            <p className="dx-ready-title">The rules in Ontario</p>
            <ul className="px-rule-list">
              {RULES.map(([glyph, title, sub]) => (
                <li key={title}>
                  <span className="px-rule-icon">
                    <Glyph name={glyph} size={17} strokeWidth={2.1} />
                  </span>
                  <span>
                    <strong>{title}</strong>
                    <em>{sub}</em>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="px-grid">
          <div className="px-setup">{loading ? <p className="dx-foot">Loading your party…</p> : <PartySetup />}</div>
          <RadioPanel onSent={show} />
        </div>
        {toast}
      </div>
    );
  }

  const isTagHolder = party.tagHolderId === user?.id;
  const tagHolder = party.members.find((m) => m.role === "tag_holder");
  const others = party.members.filter((m) => m.profileId !== user?.id);
  const paired = party.members.filter((m) => m.meshNodeId).length;

  async function shareInvite() {
    const url = joinLink(party!.joinCode, inviteKey, tagNode);
    if (navigator.share) await navigator.share({ title: `Join ${party!.name} on MapleHunt`, text: `Join code ${party!.joinCode}`, url }).catch(() => undefined);
    else await copyText(url, show, "Link copied");
  }

  const leaving = leaveLabel(party, user?.id);

  function leave() {
    if (!user || !leaving || !confirm(leaving.confirm)) return;
    void leaveOrEndParty(party!, user.id).then(
      () => show(leaving.label === "End party" ? "Party ended" : "You left the party"),
      () => show("Couldn't do that. Check your signal and try again."),
    );
  }

  return (
    <div className="dx">
      <section className="dx-hero hx-hero">
        <HeroLines />
        <div className="dx-hero-text">
          <p className="dx-hero-kicker">
            {speciesLabel(party.species)}
            {party.wmuCode ? ` · WMU ${party.wmuCode}` : ""} · {party.seasonYear} season
          </p>
          <h1 className="dx-hero-title">{party.name}</h1>
          <p className="dx-hero-sub">{isTagHolder ? "You hold the tag. Keep your crew within 5 km." : `${tagHolder?.name ?? "Your tag holder"} holds the tag. Stay within 5 km of them.`}</p>
          <div className="dx-hero-actions">
            <button type="button" className="dx-btn dx-btn-primary" onClick={() => void shareInvite()}>
              <Glyph name="send" size={18} strokeWidth={2.1} />
              Invite someone
            </button>
            <button type="button" className="dx-btn dx-btn-glass px-code-btn" onClick={() => void copyText(party.joinCode, show, "Code copied")} aria-label={`Copy join code ${party.joinCode}`}>
              {party.joinCode}
              <Glyph name="copy" size={16} strokeWidth={2.1} />
            </button>
            {leaving && (
              <button type="button" className="dx-btn dx-btn-glass px-leave-btn" onClick={leave}>
                {leaving.label}
              </button>
            )}
          </div>
        </div>
        <div className="hx-figures hx-figures-3">
          <HeroFigure value={party.members.length} label={party.members.length === 1 ? "Hunter" : "Hunters"} />
          <HeroFigure value={paired} label="Radios paired" />
          <HeroFigure value={5} label="Km limit" />
        </div>
      </section>

      <div className="px-grid">
        <div className="px-col">
          <section className="dx-card px-card">
            <div className="dx-card-head">
              <h3 className="dx-card-title">Who's in</h3>
              <span className="dx-foot">
                {party.members.length} hunter{party.members.length === 1 ? "" : "s"}
              </span>
            </div>
            <ul className="px-members">
              {party.members.map((m, i) => {
                const isYou = m.profileId === user?.id;
                const holder = m.role === "tag_holder";
                const action = isYou && !isTagHolder ? "Leave" : isTagHolder && !isYou ? "Remove" : null;
                return (
                  <li key={m.profileId} style={{ animationDelay: `${200 + i * 50}ms` }}>
                    <span className="px-avatar">
                      <Avatar initials={initials(m.name)} tone={memberTone(m, i, user?.id)} size={44} fontSize={14} />
                      {holder && (
                        <span className="px-avatar-tag" title="Tag holder">
                          <Glyph name="tag" size={11} strokeWidth={2.6} />
                        </span>
                      )}
                    </span>
                    <span className="px-member-text">
                      <strong>
                        {m.name}
                        {isYou && <em> (you)</em>}
                      </strong>
                      <span>{m.email || `Joined ${formatJoined(m.joinedAt)}`}</span>
                    </span>
                    <span className={holder ? "px-role px-role-holder" : "px-role"}>{holder ? "Tag holder" : "Hunter"}</span>
                    <span className={m.meshNodeId ? "px-radio px-radio-on" : "px-radio"}>
                      <Glyph name="radio" size={15} strokeWidth={2} />
                      {m.meshNodeId ?? "No radio"}
                    </span>
                    {action ? (
                      <button
                        type="button"
                        className={action === "Leave" ? "px-remove px-remove-leave" : "px-remove"}
                        onClick={() => {
                          if (action === "Leave") leave();
                          else if (confirm(`Remove ${m.name} from ${party.name}?`)) void removeMember(party.id, m.profileId).catch(() => undefined);
                        }}
                      >
                        {action}
                      </button>
                    ) : (
                      <span className="px-remove-none" />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <RadioPanel onSent={show} wide />
        </div>

        <div className="px-col">
          <aside className="dx-card px-card px-invite">
            <div className="dx-card-head">
              <h3 className="dx-card-title">Invite</h3>
              {isTagHolder && (
                <button
                  type="button"
                  className="dx-link"
                  onClick={() => {
                    if (confirm("Make a new code? The old one will stop working.")) void rotateJoinCode(party.id).then(() => show("New code ready"));
                  }}
                >
                  New code
                </button>
              )}
            </div>
            <div className="px-qr">
              {qr ? <img src={qr} width={200} height={200} alt={`QR code to join ${party.name}`} /> : <div className="qr-placeholder">Making QR…</div>}
              <span className="px-qr-scan" aria-hidden />
            </div>
            <p className="px-qr-sub">Point a phone camera here to join</p>
            <div className="px-joined">
              <span className="px-joined-stack">
                {others.slice(0, 4).map((m) => (
                  <Avatar key={m.profileId} initials={initials(m.name)} tone={memberTone(m, party.members.indexOf(m), user?.id)} size={28} fontSize={11} />
                ))}
              </span>
              <span>{others.length ? `${others.length} joined so far` : "No one else yet"}</span>
            </div>
          </aside>

          <section className="dx-card px-card">
            <h3 className="dx-card-title">Party settings</h3>
            <div className="px-setting">
              <span className="px-setting-icon dx-tone-blue">
                <Glyph name="timer" size={18} strokeWidth={2} />
              </span>
              <div className="px-setting-text">
                <strong>Share my spot every</strong>
                <span>Shorter uses more battery</span>
              </div>
              <Segmented label="Default share interval" variant="interval" className="dp-interval" options={intervals} value={shareInterval} onChange={setShareInterval} />
            </div>
            <div className="px-setting">
              <span className="px-setting-icon dx-tone-orange">
                <Glyph name="lock" size={18} strokeWidth={2} />
              </span>
              <div className="px-setting-text">
                <strong>Distance limit · 5 km</strong>
                <span>Set by Ontario's rules. Stay in the same WMU and within reach of each other. A radio link alone doesn't make it legal.</span>
              </div>
            </div>
          </section>
        </div>
      </div>
      {toast}
    </div>
  );
}
