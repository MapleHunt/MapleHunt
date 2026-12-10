import { useSyncExternalStore } from "react";
import { MeshtasticRadio, PositionBroadcaster, ScreenWakeLock, isWebBluetoothAvailable, webBluetoothOpener } from "@maplehunt/radio";
import type { FixSource, PartyChannelState, QuickMessage, RadioConnection, RadioService, ReceivedMessage, ReceivedPosition, ReceivedText } from "@maplehunt/radio";

// This phone's party radio (a Heltec V3 over Web Bluetooth). Positions heard
// from other radios are kept per node and passed to onHeard listeners (the 5 km check).

export interface RadioState {
  supported: boolean;
  connection: RadioConnection;
  nodeId: string;
  /** Latest position heard from each other radio, newest first. */
  heard: ReceivedPosition[];
  lastSentAt: number | null;
  error: string | null;
  /** Whether positions go out on the party's private AES-256 channel. */
  partyChannel: PartyChannelState;
}

let radio: RadioService | null = null;
let realRadio: MeshtasticRadio | null = null;
let partyKey: Uint8Array | null = null;
let state: RadioState = {
  supported: isWebBluetoothAvailable(),
  connection: "disconnected",
  nodeId: "",
  heard: [],
  lastSentAt: null,
  error: null,
  partyChannel: "default",
};
const listeners = new Set<() => void>();
const heardListeners = new Set<(pos: ReceivedPosition) => void>();
const messageListeners = new Set<(msg: ReceivedMessage) => void>();
const textListeners = new Set<(msg: ReceivedText) => void>();

function set(patch: Partial<RadioState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function message(err: unknown): string {
  if (err instanceof DOMException && err.name === "NotFoundError") return "No radio picked.";
  return err instanceof Error ? err.message : String(err);
}

let stopListening: Array<() => void> = [];

/** Lets tests (and the demo fallback) swap in another RadioService, e.g. MockRadio. */
export function setRadioService(service: RadioService, supported = true): void {
  stopBroadcasting();
  stopListening.forEach((stop) => stop());
  radio = service;
  stopListening = [
    service.onConnectionChange((connection) =>
      set({ connection, nodeId: service.nodeId, ...(connection === "connected" ? { error: null } : {}) }),
    ),
    ...(service instanceof MeshtasticRadio ? [service.onPartyChannelChange((partyChannel) => set({ partyChannel }))] : []),
    service.onMessage((msg) => messageListeners.forEach((l) => l(msg))),
    service.onText((msg) => textListeners.forEach((l) => l(msg))),
    service.onPosition((pos) => {
      const others = state.heard.filter((h) => h.packet.nodeId !== pos.packet.nodeId);
      set({ heard: [pos, ...others] });
      heardListeners.forEach((l) => l(pos));
    }),
  ];
  set({
    supported,
    connection: service.getConnection(),
    nodeId: service.nodeId,
    heard: [],
    lastSentAt: null,
    error: null,
    partyChannel: service instanceof MeshtasticRadio ? service.getPartyChannel() : "default",
  });
}

function real(): MeshtasticRadio {
  if (!realRadio) {
    const radio = new MeshtasticRadio(webBluetoothOpener(), {
      wakeLock: new ScreenWakeLock(),
      onError: (err) => set({ error: `Radio: ${message(err)}` }),
    });
    // Bluetooth usually drops while the screen is off; reconnect the moment it's back on.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") radio.reconnectNow();
    });
    realRadio = radio;
  }
  return realRadio;
}

function current(): RadioService {
  if (!radio) setRadioService(real(), isWebBluetoothAvailable());
  return radio!;
}

/** Back to the Bluetooth radio after the simulated party. A paired radio stays paired. */
export function restoreRealRadio(): void {
  setRadioService(real(), isWebBluetoothAvailable());
}

/** Opens the browser's Bluetooth chooser, so call it from a tap. */
export async function pairRadio(): Promise<void> {
  set({ error: null });
  try {
    await current().connect();
  } catch (err) {
    set({ error: message(err) });
  }
}

/** The party's AES-256 key for the radio's private channel, or null to use the default channel. */
export function setPartyKey(key: Uint8Array | null): void {
  partyKey = key;
  void real().setPartyKey(key).catch((err: unknown) => set({ error: message(err) }));
}

export function currentPartyKey(): Uint8Array | null {
  return partyKey;
}

export async function unpairRadio(): Promise<void> {
  await current().disconnect();
  set({ error: null });
}

export async function sendPosition(fix: { lat: number; lon: number; fixAt: number }): Promise<void> {
  try {
    await current().sendPosition(fix);
    set({ lastSentAt: Date.now(), error: null });
  } catch (err) {
    set({ error: message(err) });
    throw err;
  }
}

export async function sendQuickMessage(message: QuickMessage): Promise<void> {
  await current().sendMessage(message);
}

export function onMessage(listener: (msg: ReceivedMessage) => void): () => void {
  messageListeners.add(listener);
  return () => messageListeners.delete(listener);
}

export async function sendTextMessage(text: string): Promise<void> {
  await current().sendText(text);
}

export function onText(listener: (msg: ReceivedText) => void): () => void {
  textListeners.add(listener);
  return () => textListeners.delete(listener);
}

export function onHeard(listener: (pos: ReceivedPosition) => void): () => void {
  heardListeners.add(listener);
  return () => heardListeners.delete(listener);
}

let broadcaster: PositionBroadcaster | null = null;

/** Sends this phone's position every interval until stopBroadcasting(). Restarts if already running. */
export function startBroadcasting(getFix: FixSource, intervalMs: number): void {
  stopBroadcasting();
  broadcaster = new PositionBroadcaster(current(), getFix, {
    intervalMs,
    onSent: () => set({ lastSentAt: Date.now(), error: null }),
    onError: (err) => set({ error: message(err) }),
  });
  broadcaster.start();
}

export function stopBroadcasting(): void {
  broadcaster?.stop();
  broadcaster = null;
}

export function isBroadcasting(): boolean {
  return broadcaster?.running ?? false;
}

export function useRadio(): RadioState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export function channelLabel(channel: PartyChannelState): string {
  if (channel === "private") return "Private party channel (AES-256)";
  if (channel === "setting_up") return "Setting up the party channel…";
  return "Default radio channel";
}

export function connectionLabel(connection: RadioConnection): string {
  if (connection === "connected") return "Radio connected";
  if (connection === "connecting") return "Connecting to radio…";
  return "Radio not paired";
}
