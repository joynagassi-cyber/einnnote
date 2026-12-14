import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { BoardView } from "@/components/canvas/BoardView";
import { LinkTextarea } from "@/components/zettel/LinkTextarea";
import type { WhiteboardElement, ZettelCard } from "@/types";

const card: ZettelCard = { id: "z", code: "#1A1", vaultId: "v", title: "Espacement", body: "", source: "", refs: [], createdAt: "", updatedAt: "" };

function Zettel() {
  const [v, set] = useState("");
  return <LinkTextarea value={v} onChange={set} cards={[card]} onLinked={() => {}} onCreate={() => card} />;
}
function Board() {
  const [els, set] = useState<WhiteboardElement[]>([{ id: "a", kind: "rect", x: 0, y: 0, w: 80, h: 40, text: "V1", color: "var(--ink)" }]);
  const [mode, setMode] = useState<"text" | "board" | "split">("board");
  return <BoardView elements={els} onChange={set} viewMode={mode} onViewModeChange={setMode} textPane={<p>Bloc note</p>} onCreateQuestion={() => {}} />;
}
function BoardWithPosition() {
  const [els, set] = useState<WhiteboardElement[]>([{ id: "a", kind: "rect", x: 0, y: 0, w: 80, h: 40, text: "V1", color: "var(--ink)" }]);
  return <><BoardView elements={els} onChange={set} /><output aria-label="Position horizontale">{els[0]?.x}</output></>;
}

describe("composants de référence", () => {
  it("lie une fiche au clavier", () => {
    render(<Zettel />);
    const box = screen.getByRole("textbox", { name: "Dans vos propres mots" });
    fireEvent.change(box, { target: { value: "voir [[Esp", selectionStart: 10 } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(box).toHaveProperty("value", "voir [[#1A1 Espacement]] ");
  });
  it("supprime puis annule un objet depuis le clavier", () => {
    render(<Board />);
    fireEvent.click(screen.getByRole("button", { name: /Rectangle : V1/ }));
    const board = screen.getByRole("group", { name: /Planche de la note/ });
    fireEvent.keyDown(board, { key: "Delete" });
    expect(screen.getByRole("heading", { name: "Objets (0)" })).toBeTruthy();
    fireEvent.keyDown(board, { key: "z", ctrlKey: true });
    expect(screen.getByRole("heading", { name: "Objets (1)" })).toBeTruthy();
  });
  it("Échap quitte le mode Présenter et les touches +, −, 0 règlent le zoom", () => {
    const frame: WhiteboardElement = { id: "frame", kind: "frame", x: 0, y: 0, w: 240, h: 140, text: "Cadre 1", color: "var(--ink)" };
    render(<BoardView elements={[frame]} onChange={() => {}} />);
    const present = screen.getByRole("button", { name: "Présenter les cadres" });
    fireEvent.click(present);
    expect(present.getAttribute("aria-pressed")).toBe("true");
    const board = screen.getByRole("group", { name: /Planche de la note/ });
    fireEvent.keyDown(board, { key: "Escape" });
    expect(present.getAttribute("aria-pressed")).toBe("false");
    fireEvent.keyDown(board, { key: "+" });
    expect(screen.getByText("110 %")).toBeTruthy();
    fireEvent.keyDown(board, { key: "-" });
    expect(screen.getByText("100 %")).toBeTruthy();
    fireEvent.keyDown(board, { key: "0" });
    expect(screen.getByText("100 %")).toBeTruthy();
  });

  it("coalesce les déplacements répétés en une seule étape d’annulation", () => {
    render(<BoardWithPosition />);
    fireEvent.click(screen.getByRole("button", { name: /Rectangle : V1/ }));
    const board = screen.getByRole("group", { name: /Planche de la note/ });
    fireEvent.keyDown(board, { key: "ArrowRight" });
    fireEvent.keyDown(board, { key: "ArrowRight" });
    expect(screen.getByLabelText("Position horizontale").textContent).toBe("2");
    fireEvent.keyDown(board, { key: "z", ctrlKey: true });
    expect(screen.getByLabelText("Position horizontale").textContent).toBe("0");
  });

  it("expose les outils avancés et garde une vue texte / planche / les deux", () => {
    render(<Board />);
    for (const name of ["Image", "Présenter les cadres", "Exporter en SVG", "Exporter en PNG", "Points", "Quadrillé", "Uni"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: "Les deux" }));
    expect(screen.getByText("Bloc note")).toBeTruthy();
  });
  it("garde le changement de vue en lecture et masque la vue côte à côte sous 1180 px", () => {
    const onViewModeChange = vi.fn();
    render(<BoardView elements={[]} onChange={() => {}} readOnly viewMode="board" onViewModeChange={onViewModeChange} allowSplit={false} />);
    const views = screen.getByRole("group", { name: "Vue du tableau blanc" });
    expect(screen.queryByRole("button", { name: "Les deux" })).toBeNull();
    expect(screen.queryByRole("toolbar", { name: "Outils de dessin" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Texte" }));
    expect(onViewModeChange).toHaveBeenCalledWith("text");
    expect(views).toBeTruthy();
  });

  it("expose alignement, ordre des objets et création de question quand un objet est sélectionné", () => {
    render(<Board />);
    fireEvent.click(screen.getByRole("button", { name: /Rectangle : V1/ }));
    expect(screen.getByRole("button", { name: "Premier plan" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Arrière-plan" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Aligner horizontalement" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Créer une question depuis la sélection" })).toBeTruthy();
  });
});
