import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

/* Pas de DOM laissé derrière soi : le fichier monte de vrais champs. */
afterEach(cleanup);
import { isImeComposing, submitsOnEnter } from "@/lib/keyboard";

/**
 * Saisie en IME (japonais, chinois, coréen) : `Entrée` confirme la
 * composition. Un champ qui agit sur `Entrée` sans garde envoie le texte au
 * milieu de la conversion.
 *
 * Voir « IME-safe enter-to-submit » (Modern Web Guidance).
 */
const key = (patch: Record<string, unknown>) =>
  ({
    key: "Enter",
    shiftKey: false,
    isComposing: false,
    keyCode: 13,
    ...patch,
  }) as Parameters<typeof submitsOnEnter>[0];

describe("Garde IME des raccourcis Entrée", () => {
  it("reconnaît une composition en cours, y compris le keyCode 229 de Safari", () => {
    expect(isImeComposing(key({ isComposing: true }))).toBe(true);
    expect(isImeComposing(key({ keyCode: 229 }))).toBe(true);
    expect(isImeComposing(key({}))).toBe(false);
    /* Forme React : les propriétés vivent sur `nativeEvent`. */
    expect(isImeComposing({ key: "Enter", nativeEvent: { isComposing: true } })).toBe(true);
    expect(isImeComposing({ key: "Enter", nativeEvent: { keyCode: 229 } })).toBe(true);
  });

  it("n’agit que sur Entrée, hors composition", () => {
    expect(submitsOnEnter(key({}))).toBe(true);
    expect(submitsOnEnter(key({ key: "a" }))).toBe(false);
    expect(submitsOnEnter(key({ isComposing: true }))).toBe(false);
    expect(submitsOnEnter(key({ keyCode: 229 }))).toBe(false);
  });

  it("respecte la touche Maj quand elle est exigée", () => {
    expect(submitsOnEnter(key({ shiftKey: true }), { shift: true })).toBe(true);
    expect(submitsOnEnter(key({ shiftKey: true }), { shift: false })).toBe(false);
    expect(submitsOnEnter(key({ shiftKey: false }), { shift: false })).toBe(true);
  });
});

/** Un champ contrôlé minimal : ce que la garde doit laisser passer ou non. */
function Field({ onCommit }: { onCommit: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <input
      aria-label="Champ"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (submitsOnEnter(event)) {
          event.preventDefault();
          onCommit(value);
        }
      }}
    />
  );
}

describe("Un champ réel refuse la frappe de confirmation IME", () => {
  it("n’enregistre pas quand la composition est en cours", () => {
    const commits: string[] = [];
    render(<Field onCommit={(value) => commits.push(value)} />);
    const input = screen.getByLabelText("Champ");

    fireEvent.change(input, { target: { value: "にほん" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(commits).toHaveLength(0);

    fireEvent.keyDown(input, { key: "Enter" });
    expect(commits).toEqual(["にほん"]);
  });

});
