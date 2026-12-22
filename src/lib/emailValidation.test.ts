import { describe, it, expect } from "vitest";
import { isValidEmail, getEmailError } from "./emailValidation";

describe("isValidEmail", () => {
  it("accepts BITS Pilani emails", () => {
    expect(isValidEmail("f20240001@pilani.bits-pilani.ac.in")).toBe(true);
    expect(isValidEmail("F20240001@PILANI.BITS-PILANI.AC.IN")).toBe(true);
  });

  it("accepts the operator account", () => {
    expect(isValidEmail("aarceus048@gmail.com")).toBe(true);
  });

  it("rejects other domains, campuses and look-alikes", () => {
    expect(isValidEmail("someone@gmail.com")).toBe(false);
    expect(isValidEmail("f20240001@hyderabad.bits-pilani.ac.in")).toBe(false);
    expect(isValidEmail("f20240001@pilani.bits-pilani.ac.in.evil.com")).toBe(false);
  });
});

describe("getEmailError", () => {
  it("explains what is wrong", () => {
    expect(getEmailError("")).toBe("Email is required");
    expect(getEmailError("someone@gmail.com")).toMatch(/BITS Pilani email/);
    expect(getEmailError("f20240001@pilani.bits-pilani.ac.in")).toBeNull();
  });
});

describe("plus tags", () => {
  it("refuses + tags, which would let one inbox make many accounts", () => {
    expect(isValidEmail("f20240001+2@pilani.bits-pilani.ac.in")).toBe(false);
    expect(getEmailError("f20240001+2@pilani.bits-pilani.ac.in")).toMatch(/without a \+ tag/);
  });

  it("still accepts staff addresses with dots", () => {
    expect(isValidEmail("john.doe@pilani.bits-pilani.ac.in")).toBe(true);
  });
});
