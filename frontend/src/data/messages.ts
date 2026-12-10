import { useSyncExternalStore } from "react";
import type { QuickMessage, ReceivedMessage, ReceivedText } from "@maplehunt/radio";
import { onMessage, onText, sendQuickMessage, sendTextMessage } from "./radio";

// Party messages over the party radio, no signal needed: fixed quick messages (S2)
// and short typed messages.

export const MESSAGE_TEXT: Record<QuickMessage, string> = {
  deer_down: "Deer down",
  need_help: "Need help",
  heading_back: "Heading back",
  at_truck: "At truck",
};

export interface PartyMessage {
  id: number;
  nodeId: string;
  fromYou: boolean;
  /** The quick message, or null for a typed one. */
  message: QuickMessage | null;
  /** What to show: the quick message's wording, or the typed text. */
  text: string;
  at: number;
  hops: number;
}

let messages: PartyMessage[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function add(m: Omit<PartyMessage, "id">) {
  messages = [{ ...m, id: nextId++ }, ...messages].slice(0, 50);
  listeners.forEach((l) => l());
}

export function receiveMessage(m: ReceivedMessage): void {
  add({ nodeId: m.nodeId, fromYou: false, message: m.message, text: MESSAGE_TEXT[m.message], at: m.sentAt, hops: m.hops });
  navigator.vibrate?.(m.message === "need_help" ? [800, 200, 800, 200, 800] : [300]);
}

export function receiveText(m: ReceivedText): void {
  add({ nodeId: m.nodeId, fromYou: false, message: null, text: m.text, at: m.sentAt, hops: m.hops });
  navigator.vibrate?.([200, 100, 200]);
}

onMessage(receiveMessage);
onText(receiveText);

export async function sendMessage(message: QuickMessage): Promise<void> {
  await sendQuickMessage(message);
  add({ nodeId: "", fromYou: true, message, text: MESSAGE_TEXT[message], at: Date.now(), hops: 0 });
}

/** Sends a typed message to the party. Throws if the radio isn't connected or the text is too long. */
export async function sendText(text: string): Promise<void> {
  const trimmed = text.trim();
  await sendTextMessage(trimmed);
  add({ nodeId: "", fromYou: true, message: null, text: trimmed, at: Date.now(), hops: 0 });
}

export function usePartyMessages(): PartyMessage[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => messages,
  );
}

export function clearMessages(): void {
  messages = [];
  listeners.forEach((l) => l());
}
