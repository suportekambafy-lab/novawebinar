import { describe, expect, it } from "vitest";
import { samePhone } from "./contact-match";

describe("o mesmo telefone escrito de duas maneiras", () => {
  it("com e sem indicativo", () => {
    expect(samePhone("+351917225891", "917225891")).toBe(true);
    expect(samePhone("917 225 891", "00351 917 225 891")).toBe(true);
  });
  it("com o zero à frente", () => {
    expect(samePhone("0917225891", "+351917225891")).toBe(true);
  });
  it("indicativos diferentes não são a mesma pessoa", () => {
    expect(samePhone("+351917225891", "+244917225891")).toBe(false);
  });
  it("um número curto ou vazio não casa com nada", () => {
    expect(samePhone("25891", "+351917225891")).toBe(false);
    expect(samePhone("", "+351917225891")).toBe(false);
    expect(samePhone(null, null)).toBe(false);
  });
});
