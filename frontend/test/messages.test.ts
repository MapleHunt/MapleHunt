import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { MockMesh } from "@maplehunt/radio";
import { clearMessages, sendMessage, sendText, usePartyMessages } from "../src/data/messages";
import { setRadioService } from "../src/data/radio";

afterEach(() => clearMessages());

describe("quick party messages", () => {
  it("shows messages heard over the radio and the ones you sent", async () => {
    const mesh = new MockMesh();
    const mine = mesh.addRadio("!00000001");
    const arsh = mesh.addRadio("!00000002");
    setRadioService(mine);
    await mine.connect();
    await arsh.connect();
    const vibrate = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    const { result } = renderHook(() => usePartyMessages());

    await act(() => arsh.sendMessage("need_help"));
    await act(() => sendMessage("heading_back"));

    expect(result.current.map((m) => [m.fromYou, m.message])).toEqual([
      [true, "heading_back"],
      [false, "need_help"],
    ]);
    expect(result.current[1]!.nodeId).toBe("!00000002");
    expect(vibrate).toHaveBeenCalledWith([800, 200, 800, 200, 800]);
  });

  it("sends and receives typed messages in the same list", async () => {
    const mesh = new MockMesh();
    const mine = mesh.addRadio("!00000004");
    const arsh = mesh.addRadio("!00000005");
    setRadioService(mine);
    await mine.connect();
    await arsh.connect();
    const { result } = renderHook(() => usePartyMessages());

    await act(() => arsh.sendText("Buck crossing the creek"));
    await act(() => sendText("  On my way  "));
    await act(() => arsh.sendMessage("at_truck"));

    expect(result.current.map((m) => [m.fromYou, m.message, m.text])).toEqual([
      [false, "at_truck", "At truck"],
      [true, null, "On my way"],
      [false, null, "Buck crossing the creek"],
    ]);
  });

  it("can't send without a connected radio", async () => {
    const mesh = new MockMesh();
    setRadioService(mesh.addRadio("!00000003"));
    await expect(sendMessage("deer_down")).rejects.toThrow("not connected");
  });
});
