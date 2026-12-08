import { useSyncExternalStore } from "react";
import type { QuickMessage, ReceivedMessage } from "@maplehunt/radio";
import { onMessage, sendQuickMessage } from "./radio";

// Quick party messages (S2): fixed messages sent over the party radio, no signal needed.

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
  message: QuickMessage;
  at: number;
  hops: number;
}

let messages: PartyMessage[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function add(m: Omit<PartyMessage, "id">) {
  messages = [{ ...m, id: nextId++ }, ...messages].slice(0, 30);
  listeners.forEach((l) => l());
}

export function receiveMessage(m: ReceivedMessage): void {
  add({ nodeId: m.nodeId, fromYou: false, message: m.message, at: m.sentAt, hops: m.hops });
  navigator.vibrate?.(m.message === "need_help" ? [800, 200, 800, 200, 800] : [300]);
}

onMessage(receiveMessage);

export async function sendMessage(message: QuickMessage): Promise<void> {
  await sendQuickMessage(message);
  add({ nodeId: "", fromYou: true, message, at: Date.now(), hops: 0 });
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
