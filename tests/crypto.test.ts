import { describe, expect, it } from "vitest";
import { decryptJson, encryptJson } from "@/lib/crypto";

const secret = "x".repeat(40);

describe("token encryption", () => {
  it("round-trips", () => {
    const tokens = { access_token: "a", refresh_token: "r", expiry_date: 123 };
    expect(decryptJson(encryptJson(tokens, secret), secret)).toEqual(tokens);
  });
  it("fails with the wrong secret", () => {
    expect(() => decryptJson(encryptJson({ a: 1 }, secret), "y".repeat(40))).toThrow();
  });
  it("uses a fresh IV each time", () => {
    expect(encryptJson({ a: 1 }, secret)).not.toEqual(encryptJson({ a: 1 }, secret));
  });
});
