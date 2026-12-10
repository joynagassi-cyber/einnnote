import { describe, expect, it } from "vitest";
import { insertLink, nextZettelCode, openLinkQuery } from "./wikilink";

describe("zettelkasten", () => {
  it("repère le crochet ouvert au curseur, même au milieu du texte", () => {
    expect(openLinkQuery("voir [[Esp et suite", 10)).toBe("Esp");
    expect(openLinkQuery("voir [[A]] ", 11)).toBeNull();
  });
  it("insère sans perdre la fin", () => {
    expect(insertLink("voir [[Esp et suite", 10, { code: "#1A2", title: "Espacement" }).text)
      .toBe("voir [[#1A2 Espacement]]  et suite");
  });
  it("ne réutilise pas un code", () => {
    const cards = [{ vaultId: "v", code: "#1A1" }, { vaultId: "v", code: "#1A3" }];
    expect(nextZettelCode(cards, "v")).toBe("#1A2");
    expect(nextZettelCode([], "v")).toBe("#1A1");
  });
});
