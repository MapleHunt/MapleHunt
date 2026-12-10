import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Glyph } from "../../components/ui";
import { LogoMark } from "../../components/Logo";
import { ask, useAssistant } from "../../data/assistant";
import { REGULATIONS_URL, suggestedQuestions } from "../../data/constants";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import { MobileHeader } from "../../layout/MobileShell";
import { AssistantAnswer } from "../shared/AssistantAnswer";
import "./mobile-screens.css";

// Figma "06 Assistant", answered by Gemini from the saved regulations.

export function AssistantScreen() {
  const { turns } = useAssistant();
  const online = useOnlineStatus();
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end", behavior: "smooth" });
  }, [turns]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void ask(draft);
    setDraft("");
  }

  return (
    <>
      <MobileHeader
        kicker="Ontario rules"
        title="Ask"
        action={{ glyph: "book", label: "Open the hunting regulations", onClick: () => window.open(REGULATIONS_URL, "_blank", "noopener") }}
      />
      <div className="m-body ma">
        <div className="ma-conversation">
          {!online && (
            <p className="ma-offline">
              <Glyph name="cloudOff" size={16} strokeWidth={2.2} />
              No signal. Answers need a connection.
            </p>
          )}

          {turns.length === 0 && (
            <div className="ma-empty">
              <LogoMark size={64} className="ma-empty-mark" />
              <h2 className="ma-empty-title">What do you want to know?</h2>
              <p className="ma-empty-sub">Answers come from Ontario's hunting regulations, with the page they're on.</p>
              <div className="ma-suggest">
                {suggestedQuestions.map((q) => (
                  <button key={q} type="button" className="ma-suggest-row" disabled={!online} onClick={() => void ask(q)}>
                    <span>{q}</span>
                    <Glyph name="chevronRight" size={18} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {turns.map((turn) => (
            <div key={turn.id} className="ma-conversation">
              <p className="ma-question">{turn.question}</p>
              <div className="ma-reply">
                <div className="ma-identity">
                  <LogoMark size={26} className="ma-mark" />
                  <span className="ma-name">MapleHunt</span>
                </div>
                <AssistantAnswer turn={turn} size="mobile" />
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>

        <div className="ma-composer">
          <form className="ma-input" onSubmit={handleSubmit}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask anything about the rules" aria-label="Ask a hunting question" maxLength={500} />
            <button type="submit" className="ma-send" aria-label="Send question" disabled={!draft.trim()}>
              <Glyph name="arrowUp" size={20} strokeWidth={2.4} />
            </button>
          </form>
          <p className="ma-footnote">A summary. Check the official rules before you act.</p>
        </div>
      </div>
    </>
  );
}
