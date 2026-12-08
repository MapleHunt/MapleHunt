import { describe, expect, it } from "vitest";
import { GENERAL_NOTE, NOT_FOUND, finalAnswer, parseAnswer } from "./prompt.ts";

describe("finalAnswer", () => {
  it("passes a cited regulations answer through", () => {
    expect(finalAnswer("Wear **400 sq in** of hunter orange.", "regulations", 1)).toEqual({ answer: "Wear **400 sq in** of hunter orange.", basis: "regulations" });
  });

  it("refuses a rules answer that cites nothing", () => {
    expect(finalAnswer("Season opens Nov 2.", "general", 0)).toEqual({ answer: NOT_FOUND, basis: "general" });
    expect(finalAnswer("Season opens Nov 2.", "regulations", 0)).toEqual({ answer: NOT_FOUND, basis: "general" });
  });

  it("adds the confirm note to a cited answer that mixes in other knowledge", () => {
    expect(finalAnswer("Tag it right away.", "mixed", 2).answer).toBe(`Tag it right away.\n\n${GENERAL_NOTE}`);
  });

  it("answers questions that aren't about the rules", () => {
    expect(finalAnswer("Pack layers and a headlamp.", "other", 0)).toEqual({ answer: "Pack layers and a headlamp.", basis: "other" });
  });
});

describe("parseAnswer", () => {
  it("reads the model's JSON", () => {
    expect(parseAnswer('{"answer":"Yes.","sources":[1],"basis":"regulations"}')).toEqual({ answer: "Yes.", sourceIndexes: [1], basis: "regulations" });
  });

  it("treats text that isn't JSON as uncited", () => {
    expect(parseAnswer("Probably fine.").basis).toBe("general");
  });
});
