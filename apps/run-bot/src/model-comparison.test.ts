import { describe, expect, it } from "vitest";
import { inputOf, verify } from "../scripts/decision-set.ts";
import { compatible, loads, menu, reflex, schedule } from "../scripts/comparison.ts";

const dev = verify().panels.get("dev")!;
const observed = dev.map(inputOf);

describe("M4 isolated decision replay", () => {
  it.each(loads)("gives each of %i concurrent characters exactly one complete pass", width => {
    const cases = Array.from({ length: 56 }, (_, n) => n);
    const rounds = schedule(cases, width);
    expect(rounds).toHaveLength(56);
    for (const round of rounds) expect(new Set(round).size).toBe(width);
    for (let i = 0; i < width; i++)
      expect(rounds.map(group => group[i]).sort((a, b) => a! - b!)).toEqual(cases);
  });

  it("keeps the key outside the ranker and every correct dev action in its menu", () => {
    for (const row of dev) {
      const input = inputOf(row);
      const { actions, prompt } = menu(input);
      expect(prompt).not.toContain(input.id);
      expect(prompt).not.toContain(String(row.seed));
      expect(prompt).not.toContain(row.actor);
      expect(menu({ ...input, id: "foreign" } as typeof input)).toEqual({ actions, prompt });
      expect(actions).toContainEqual(row.answer);
      expect(new Set(actions.map(a => JSON.stringify(a))).size).toBe(actions.length);
      expect(actions.every(a => compatible(input, a))).toBe(true);
      expect(compatible(input, { skill: "idle", target: "none" })).toBe(true);
      expect(compatible(input, { skill: "craft_item", target: "none" })).toBe(false);
    }
  });

  it("only bypasses planning for nearby reachable threats or visible progressing digs", () => {
    const decisions = observed.map(reflex).filter(Boolean);
    expect(decisions.map(d => d?.skill).sort()).toEqual(["flee", "flee", "flee", "harvest", "harvest", "harvest"]);
    const work = structuredClone(observed.find(i => i.state.data.current)!);
    const data = work.state.data;
    const current = data.current as { progressing: boolean; target: string };
    const nearby = data.nearby as { mobs: unknown[]; blocks: unknown[] };
    const mob = { id: "entity:999", dist: 4, reachable: true, hostile: true };
    nearby.mobs = [mob];
    expect(reflex(work)).toEqual({ skill: "flee", target: mob.id });
    for (const change of [{ reachable: false }, { hostile: false }, { dist: 5 }]) {
      nearby.mobs = [{ ...mob, ...change }];
      expect(reflex(work)).toEqual({ skill: "harvest", target: current.target });
    }
    current.progressing = false;
    expect(reflex(work)).toBeUndefined();
    current.progressing = true;
    nearby.blocks = [];
    expect(reflex(work)).toBeUndefined();
  });

  it("distinguishes a compatible recipient from the correct recipient", () => {
    const input = observed.find(i => menu(i).actions.some(a => a.skill === "go_to"))!;
    const peers = (input.state.data.nearby as { players: { name: string }[] }).players;
    for (const peer of peers) {
      expect(compatible(input, { skill: "share_food", target: "player:" + peer.name })).toBe(true);
    }
    expect(compatible(input, { skill: "share_food", target: "entity:unknown" })).toBe(false);
    expect(compatible(input, { skill: "flee", target: "player:" + peers[0]!.name })).toBe(false);
  });
});
