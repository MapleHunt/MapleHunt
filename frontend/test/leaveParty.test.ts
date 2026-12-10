import { describe, expect, it } from "vitest";
import { leaveLabel } from "../src/data/party";
import type { Party, PartyMember } from "../src/data/party";

const member = (profileId: string, role: PartyMember["role"]): PartyMember => ({
  profileId,
  name: profileId,
  email: "",
  role,
  joinedAt: "2026-12-01T00:00:00Z",
  meshNodeId: null,
});

const party = (members: PartyMember[]): Party => ({
  id: "p1",
  name: "Ridge Camp",
  species: "deer",
  wmuCode: null,
  seasonYear: 2026,
  joinCode: "MH-ABC123",
  tagHolderId: "holder",
  members,
  fetchedAt: "",
});

describe("leave party option", () => {
  it("lets a member leave", () => {
    expect(leaveLabel(party([member("holder", "tag_holder"), member("me", "member")]), "me")?.label).toBe("Leave party");
  });

  it("lets a tag holder on their own leave (deleting the party)", () => {
    const l = leaveLabel(party([member("holder", "tag_holder")]), "holder");
    expect(l?.label).toBe("Leave party");
    expect(l?.confirm).toMatch(/deleted/);
  });

  it("asks a tag holder with a crew to end the party for everyone", () => {
    const l = leaveLabel(party([member("holder", "tag_holder"), member("me", "member")]), "holder");
    expect(l?.label).toBe("End party");
    expect(l?.confirm).toMatch(/All 2 members/);
  });

  it("shows nothing to someone not in the party", () => {
    expect(leaveLabel(party([member("holder", "tag_holder")]), "stranger")).toBeNull();
    expect(leaveLabel(party([member("holder", "tag_holder")]), undefined)).toBeNull();
  });
});
