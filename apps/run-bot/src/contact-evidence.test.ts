import { expect, it } from "vitest";
import { contactEvidence, type ContactTurn } from "../scripts/contact-evidence.ts";
import { historyKey } from "./join.js";

it("isolates same-name emergent saves from legacy saves", () => {
  expect(historyKey("Wren")).toBe("Wren");
  expect(historyKey("Wren", true)).toBe(".emergent/Wren");
  for (const name of ["..", "../Wren", ".emergent/Wren"]) expect(() => historyKey(name, true)).toThrow();
});

it("requires exposure before first production, delayed transfer and separate recall", () => {
  const names = ["A", "B", "C"];
  const recall = { A: "x", B: "x", C: "x" };
  const turn = (speaker: string, to: string, at: number): ContactTurn =>
    ({ speaker, to, at, word: "x", heard: [{ by: to, at: at + 100 }] });
  const turns = [turn("A", "B", 0), turn("B", "A", 500), turn("A", "C", 25_000), turn("C", "A", 26_000)];
  const check = () => contactEvidence(names, turns, recall).converged;
  expect(check()).toBe(true);
  expect(contactEvidence(names, turns.slice(0, 3), recall).converged).toBe(false);
  expect(contactEvidence(names, turns, { ...recall, B: "y" }).converged).toBe(false);
  expect(contactEvidence(names, [...turns, { ...turn("A","C",30_000), word: "y" }], recall).converged).toBe(false);
  turns[2]!.at = 500;
  expect(check()).toBe(false);
  turns[2]!.at = 25_000;
  turns[2]!.heard[0]!.at = 26_100;
  expect(check()).toBe(false);
  turns[2]!.heard = [];
  expect(check()).toBe(false);
});
