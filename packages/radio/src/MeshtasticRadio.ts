import { MESSAGE_PAYLOAD_BYTES, decodeMessage, encodeMessage, type QuickMessage } from "./messageCodec";
import { decodePosition, encodePosition, POSITION_PAYLOAD_BYTES } from "./positionCodec";
import { decodeText, encodeText, isTextPayload } from "./textCodec";
import {
  RadioNotConnectedError,
  type ConnectionListener,
  type MessageListener,
  type PositionListener,
  type RadioConnection,
  type RadioService,
  type TextListener,
  type Unsubscribe,
} from "./RadioService";

/** Meshtastic port for app-defined payloads; firmware relays it like any other packet. */
export const PRIVATE_APP_PORT = 256;

/** The parts of a received Meshtastic MeshPacket that the radio layer needs. */
export interface MeshPacketIn {
  from: number;
  channel: number;
  portnum: number;
  payload: Uint8Array;
  hopStart?: number;
  hopLimit?: number;
  rxSnr?: number;
}

/** Name of the party channel we add to the radio (Meshtastic allows 11 characters). */
export const PARTY_CHANNEL_NAME = "MapleHunt";

export type ChannelRole = "disabled" | "primary" | "secondary";

export interface RadioChannel {
  index: number;
  role: ChannelRole;
  name: string;
  psk: Uint8Array;
}

/** Which channel positions go out on: the radio's default one, or the party's private AES-256 one. */
export type PartyChannelState = "default" | "setting_up" | "private";

/** A configured connection to one radio. `webBluetoothOpener` makes the real one. */
export interface MeshLink {
  readonly nodeNum: number;
  /** The radio's channel table, as it reported it while connecting. */
  readonly channels?: readonly RadioChannel[];
  writeChannel?(channel: RadioChannel): Promise<void>;
  send(payload: Uint8Array, channel: number): Promise<void>;
  onPacket(listener: (packet: MeshPacketIn) => void): Unsubscribe;
  /** Fires when the link drops without `close()` being called. */
  onDrop(listener: () => void): Unsubscribe;
  close(): Promise<void>;
}

/**
 * Opens a link. `reconnect` is false when the user tapped "Pair" (the browser
 * may show its device chooser) and true for automatic retries, which must reuse
 * the radio picked earlier because the chooser needs a tap.
 */
export type LinkOpener = (reconnect: boolean) => Promise<MeshLink>;

export interface WakeLockLike {
  acquire(): Promise<void>;
  release(): Promise<void>;
}

export interface Timers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface MeshtasticRadioOptions {
  /** Channel index of the party channel on the radio. Default 0. */
  channel?: number;
  /** Delays between reconnect attempts; the last one repeats. */
  retryDelaysMs?: number[];
  /** Extra tries, with these delays, when the first pairing fails for any reason but the user cancelling. */
  pairRetryDelaysMs?: number[];
  wakeLock?: WakeLockLike;
  timers?: Timers;
  now?: () => number;
  /** Called when a reconnect attempt fails. */
  onError?: (err: unknown) => void;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/**
 * Where the party channel goes on a radio: the slot that already has the key,
 * else our own slot from an earlier party, else the first unused one.
 * `write` is false when the radio already has the key.
 */
export function pickPartySlot(channels: readonly RadioChannel[], key: Uint8Array): { index: number; write: boolean } | null {
  const match = channels.find((c) => c.role !== "disabled" && sameBytes(c.psk, key));
  if (match) return { index: match.index, write: false };
  const ours = channels.find((c) => c.role === "secondary" && c.name === PARTY_CHANNEL_NAME);
  if (ours) return { index: ours.index, write: true };
  const free = channels.find((c) => c.role === "disabled" && c.index > 0);
  return free ? { index: free.index, write: true } : null;
}

const realTimers: Timers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (h) => globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
};

/** The user closed the browser's radio chooser, or no radio has been picked: retrying won't help. */
export function isPairingCancelled(err: unknown): boolean {
  const e = err as { name?: string; message?: string } | null;
  return e?.name === "NotFoundError" || /cancel|no radio picked/i.test(e?.message ?? "");
}

export function nodeIdFromNum(num: number): string {
  return `!${(num >>> 0).toString(16).padStart(8, "0")}`;
}

/**
 * The real party radio: a Heltec V3 running Meshtastic, reached over Web
 * Bluetooth. Bluetooth drops when the phone screen turns off or the radio
 * goes out of reach, so a drop the user didn't ask for keeps retrying with
 * backoff until it reconnects or the user disconnects. The screen wake lock is
 * held while the radio is in use to make those drops rarer.
 */
export class MeshtasticRadio implements RadioService {
  private connection: RadioConnection = "disconnected";
  private link: MeshLink | null = null;
  private unsubscribeLink: Unsubscribe[] = [];
  private nodeNum: number | null = null;
  private seq = 0;
  private messageSeq = 0;
  private textSeq = 0;
  private wanted = false;
  private attempt = 0;
  private retryHandle: unknown = null;
  private readonly lastSeq = new Map<string, number>();
  private readonly lastMessageSeq = new Map<string, number>();
  private readonly lastTextSeq = new Map<string, number>();
  private readonly positionListeners = new Set<PositionListener>();
  private readonly messageListeners = new Set<MessageListener>();
  private readonly textListeners = new Set<TextListener>();
  private readonly connectionListeners = new Set<ConnectionListener>();
  private readonly channelListeners = new Set<(state: PartyChannelState) => void>();
  private partyKey: Uint8Array | null = null;
  private partyChannel: number | null = null;
  private channelState: PartyChannelState = "default";
  private readonly channel: number;
  private readonly retryDelaysMs: number[];
  private readonly pairRetryDelaysMs: number[];
  private readonly timers: Timers;
  private readonly now: () => number;
  private readonly onError: (err: unknown) => void;

  constructor(
    private readonly openLink: LinkOpener,
    private readonly options: MeshtasticRadioOptions = {},
  ) {
    this.channel = options.channel ?? 0;
    // Short waits: in the field a dropped radio should be back before the next position is due.
    this.retryDelaysMs = options.retryDelaysMs ?? [1_000, 2_000, 3_000, 5_000, 10_000];
    // Android often fails the first Bluetooth connection right after the radio is picked.
    this.pairRetryDelaysMs = options.pairRetryDelaysMs ?? [1_000, 2_500];
    this.timers = options.timers ?? realTimers;
    this.now = options.now ?? Date.now;
    this.onError = options.onError ?? (() => {});
  }

  /** `!` + the radio's node number in hex, like the Meshtastic app. Empty until first connected. */
  get nodeId(): string {
    return this.nodeNum === null ? "" : nodeIdFromNum(this.nodeNum);
  }

  getConnection(): RadioConnection {
    return this.connection;
  }

  /** Pair and connect. Rejects if the user cancels the chooser or the radio can't be reached. */
  async connect(): Promise<void> {
    if (this.connection !== "disconnected") return;
    this.wanted = true;
    this.setConnection("connecting");
    try {
      this.attach(await this.openFirst());
    } catch (err) {
      this.wanted = false;
      this.setConnection("disconnected");
      throw err;
    }
  }

  /** While reconnecting, try straight away instead of waiting (e.g. the screen just came back on). */
  reconnectNow(): void {
    if (!this.wanted || this.connection !== "connecting" || this.retryHandle === null) return;
    this.cancelRetry();
    void this.retry();
  }

  private async openFirst(): Promise<MeshLink> {
    try {
      return await this.openLink(false);
    } catch (err) {
      if (isPairingCancelled(err)) throw err;
      let last = err;
      for (const delay of this.pairRetryDelaysMs) {
        await new Promise<void>((resolve) => this.timers.setTimeout(resolve, delay));
        if (!this.wanted) break;
        try {
          return await this.openLink(true);
        } catch (retryErr) {
          last = retryErr;
          if (isPairingCancelled(retryErr)) break;
        }
      }
      throw last;
    }
  }

  async disconnect(): Promise<void> {
    this.wanted = false;
    this.cancelRetry();
    const link = this.link;
    this.detach();
    this.setConnection("disconnected");
    await this.options.wakeLock?.release();
    await link?.close();
  }

  async sendPosition(fix: { lat: number; lon: number; fixAt: number }): Promise<void> {
    if (this.connection !== "connected" || !this.link) throw new RadioNotConnectedError();
    const payload = encodePosition({ ...fix, seq: this.seq });
    this.seq = (this.seq + 1) & 0xffff;
    await this.link.send(payload, this.partyChannel ?? this.channel);
  }

  async sendMessage(message: QuickMessage): Promise<void> {
    if (this.connection !== "connected" || !this.link) throw new RadioNotConnectedError();
    const payload = encodeMessage({ message, sentAt: this.now(), seq: this.messageSeq });
    this.messageSeq = (this.messageSeq + 1) & 0xffff;
    await this.link.send(payload, this.partyChannel ?? this.channel);
  }

  onMessage(listener: MessageListener): Unsubscribe {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  async sendText(text: string): Promise<void> {
    if (this.connection !== "connected" || !this.link) throw new RadioNotConnectedError();
    const payload = encodeText({ text, sentAt: this.now(), seq: this.textSeq });
    this.textSeq = (this.textSeq + 1) & 0xffff;
    await this.link.send(payload, this.partyChannel ?? this.channel);
  }

  onText(listener: TextListener): Unsubscribe {
    this.textListeners.add(listener);
    return () => this.textListeners.delete(listener);
  }

  getPartyChannel(): PartyChannelState {
    return this.channelState;
  }

  onPartyChannelChange(listener: (state: PartyChannelState) => void): Unsubscribe {
    this.channelListeners.add(listener);
    return () => this.channelListeners.delete(listener);
  }

  /**
   * Use the party's AES-256 key (from the invite QR) as a private channel on the
   * radio. Until it's set up, and if the radio can't take it, positions keep
   * going out on the default channel so the party still hears each other.
   */
  async setPartyKey(key: Uint8Array | null): Promise<void> {
    if (key && this.partyKey && sameBytes(key, this.partyKey)) return;
    this.partyKey = key ? new Uint8Array(key) : null;
    this.usePartyChannel(null);
    if (this.link) await this.applyPartyKey(this.link);
  }

  onPosition(listener: PositionListener): Unsubscribe {
    this.positionListeners.add(listener);
    return () => this.positionListeners.delete(listener);
  }

  onConnectionChange(listener: ConnectionListener): Unsubscribe {
    this.connectionListeners.add(listener);
    return () => this.connectionListeners.delete(listener);
  }

  private attach(link: MeshLink): void {
    if (!this.wanted) {
      void link.close();
      return;
    }
    this.link = link;
    this.nodeNum = link.nodeNum;
    this.attempt = 0;
    this.unsubscribeLink = [link.onPacket((p) => this.receive(p)), link.onDrop(() => this.dropped())];
    this.setConnection("connected");
    void this.options.wakeLock?.acquire().catch(this.onError);
    void this.applyPartyKey(link);
  }

  private async applyPartyKey(link: MeshLink): Promise<void> {
    const key = this.partyKey;
    if (!key || !link.channels) return;
    const slot = pickPartySlot(link.channels, key);
    if (!slot) {
      this.onError(new Error("The radio has no free channel slot for the party. Using the default channel."));
      return;
    }
    if (!slot.write) {
      this.usePartyChannel(slot.index);
      return;
    }
    if (!link.writeChannel) return;
    this.setChannelState("setting_up");
    try {
      await link.writeChannel({ index: slot.index, role: "secondary", name: PARTY_CHANNEL_NAME, psk: key });
      if (this.link === link && this.partyKey === key) this.usePartyChannel(slot.index);
    } catch (err) {
      if (this.partyKey === key) this.usePartyChannel(null);
      this.onError(err);
    }
  }

  private usePartyChannel(index: number | null): void {
    this.partyChannel = index;
    this.setChannelState(index === null ? "default" : "private");
  }

  private setChannelState(state: PartyChannelState): void {
    if (state === this.channelState) return;
    this.channelState = state;
    for (const listener of this.channelListeners) listener(state);
  }

  private detach(): void {
    for (const unsubscribe of this.unsubscribeLink) unsubscribe();
    this.unsubscribeLink = [];
    this.link = null;
    this.usePartyChannel(null);
  }

  private dropped(): void {
    this.detach();
    if (!this.wanted) return;
    this.setConnection("connecting");
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    const delay = this.retryDelaysMs[Math.min(this.attempt, this.retryDelaysMs.length - 1)] ?? 30_000;
    this.attempt++;
    this.retryHandle = this.timers.setTimeout(() => {
      this.retryHandle = null;
      void this.retry();
    }, delay);
  }

  private async retry(): Promise<void> {
    if (!this.wanted) return;
    try {
      this.attach(await this.openLink(true));
    } catch (err) {
      this.onError(err);
      if (this.wanted) this.scheduleRetry();
    }
  }

  private cancelRetry(): void {
    if (this.retryHandle !== null) this.timers.clearTimeout(this.retryHandle);
    this.retryHandle = null;
  }

  private receive(packet: MeshPacketIn): void {
    if (packet.portnum !== PRIVATE_APP_PORT) return;
    // Also listen on the default channel: a member who joined by typing the code has no key.
    if (packet.channel !== this.channel && packet.channel !== this.partyChannel) return;
    if (packet.from === this.nodeNum) return;
    const hops = packet.hopStart && packet.hopLimit !== undefined ? packet.hopStart - packet.hopLimit + 1 : 1;
    // Checked first: a short text can be the same length as a quick message.
    if (isTextPayload(packet.payload)) return this.receiveText(packet, hops);
    if (packet.payload.length === MESSAGE_PAYLOAD_BYTES) return this.receiveMessage(packet, hops);
    if (packet.payload.length !== POSITION_PAYLOAD_BYTES) return;

    let position;
    try {
      position = decodePosition(packet.payload);
    } catch {
      return;
    }
    const nodeId = nodeIdFromNum(packet.from);
    if (this.lastSeq.get(nodeId) === position.seq) return;
    this.lastSeq.set(nodeId, position.seq);

    // hopStart is the hop limit the sender used; firmware older than 2.3 leaves it at 0.
    const received = {
      packet: { nodeId, ...position },
      receivedAt: this.now(),
      hops,
      ...(packet.rxSnr !== undefined && packet.rxSnr !== 0 ? { snr: packet.rxSnr } : {}),
    };
    for (const listener of this.positionListeners) listener(received);
  }

  private receiveMessage(packet: MeshPacketIn, hops: number): void {
    let m;
    try {
      m = decodeMessage(packet.payload);
    } catch {
      return;
    }
    const nodeId = nodeIdFromNum(packet.from);
    if (this.lastMessageSeq.get(nodeId) === m.seq) return;
    this.lastMessageSeq.set(nodeId, m.seq);
    for (const listener of this.messageListeners) listener({ nodeId, message: m.message, sentAt: m.sentAt, receivedAt: this.now(), hops });
  }

  private receiveText(packet: MeshPacketIn, hops: number): void {
    let t;
    try {
      t = decodeText(packet.payload);
    } catch {
      return;
    }
    const nodeId = nodeIdFromNum(packet.from);
    if (this.lastTextSeq.get(nodeId) === t.seq) return;
    this.lastTextSeq.set(nodeId, t.seq);
    for (const listener of this.textListeners) listener({ nodeId, text: t.text, sentAt: t.sentAt, receivedAt: this.now(), hops });
  }

  private setConnection(state: RadioConnection): void {
    if (state === this.connection) return;
    this.connection = state;
    for (const listener of this.connectionListeners) listener(state);
  }
}
