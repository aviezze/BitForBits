import { describe, it, expect } from "vitest";
import { containsOffensiveLanguage, getOffensiveTerms } from "./profanityFilter";

describe("containsOffensiveLanguage", () => {
  it("allows normal complaints", () => {
    expect(containsOffensiveLanguage("The ceiling fan in room 214 is not working")).toBe(false);
    expect(containsOffensiveLanguage("Water leaking near the Gandhi bhawan washroom")).toBe(false);
    expect(containsOffensiveLanguage("Please make sure the WiFi router is fixed")).toBe(false);
    expect(containsOffensiveLanguage("Fan 2 saal se kharab hai")).toBe(false);
  });

  it("blocks English and Hindi abuse, in any case", () => {
    expect(containsOffensiveLanguage("this is shit")).toBe(true);
    expect(containsOffensiveLanguage("STUPID caretaker")).toBe(true);
    expect(containsOffensiveLanguage("bhenchod")).toBe(true);
  });

  it("gives the same answer when called repeatedly", () => {
    expect(containsOffensiveLanguage("this is shit")).toBe(true);
    expect(containsOffensiveLanguage("this is shit")).toBe(true);
  });

  it("handles empty input", () => {
    expect(containsOffensiveLanguage("")).toBe(false);
  });
});

describe("getOffensiveTerms", () => {
  it("lists each offensive word once", () => {
    expect(getOffensiveTerms("idiot idiot moron")).toEqual(["idiot", "moron"]);
  });
});
