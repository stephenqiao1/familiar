import { Vec3 } from "vec3";
import { describe, expect, it } from "vitest";
import { fakeBot } from "../primitives/fake-bot.test-helper.js";
import { sleep, sleepProblem } from "./sleep.js";

/** A bot at night beside its bed (the fake's bed is at 0,63,1). */
function atNight(over: { isDay?: boolean; sleeping?: boolean } = {}) {
  const bot = fakeBot();
  Object.assign(bot.state, { time: { isDay: over.isDay ?? false }, isSleeping: over.sleeping ?? false });
  return bot;
}

describe("sleepProblem", () => {
  it("is null at night, near the bed, with nothing hostile close", () => {
    expect(sleepProblem(atNight().ctx)).toBeNull();
    expect(sleep.canRun(atNight().ctx)).toBe(true);
  });
  it("says why not: day, already asleep, no bed in reach, a hostile near", () => {
    expect(sleepProblem(atNight({ isDay: true }).ctx)).toBe("it is day");
    expect(sleepProblem(atNight({ sleeping: true }).ctx)).toBe("already asleep");
    const far = atNight();
    far.state.entity.position = new Vec3(200.5, 63, 0.5);
    expect(sleepProblem(far.ctx)).toBe("no bed in reach");
    expect(sleep.canRun(far.ctx)).toBe(false);
    const hunted = fakeBot({ entities: [{ id: 7, name: "zombie", type: "hostile", position: new Vec3(3.5, 63, 0.5), height: 1.8, isValid: true }] });
    Object.assign(hunted.state, { time: { isDay: false }, isSleeping: false });
    expect(sleepProblem(hunted.ctx)).toBe("a hostile is near");
  });

  it("reports 'all nearby beds are occupied' when the only bed is occupied, and switches to a spare free bed when available", () => {
    const props = new Map<string, Record<string, unknown>>([
      ["0,63,1", { part: "head", facing: "south", occupied: true }],
    ]);
    const single = fakeBot({ blocks: { "0,63,1": "red_bed" } });
    Object.assign(single.state, { time: { isDay: false }, isSleeping: false });
    const origAt = single.state.blockAt;
    single.state.blockAt = (pos: Vec3) => {
      const b = origAt(pos);
      const p = props.get(`${b.position.x},${b.position.y},${b.position.z}`);
      return p ? ({ ...b, getProperties: () => p } as typeof b) : b;
    };
    expect(sleepProblem(single.ctx)).toBe("all nearby beds are occupied");
    expect(sleep.canRun(single.ctx)).toBe(false);

    // Add a 2nd unoccupied bed nearby at (2, 63, 1): sleepProblem clears!
    const dual = fakeBot({ blocks: { "0,63,1": "red_bed", "2,63,1": "red_bed" } });
    props.set("2,63,1", { part: "head", facing: "south", occupied: false });
    Object.assign(dual.state, {
      time: { isDay: false },
      isSleeping: false,
      findBlocks: () => [new Vec3(0, 63, 1), new Vec3(2, 63, 1)],
    });
    const origDualAt = dual.state.blockAt;
    dual.state.blockAt = (pos: Vec3) => {
      const b = origDualAt(pos);
      const p = props.get(`${b.position.x},${b.position.y},${b.position.z}`);
      return p ? ({ ...b, getProperties: () => p } as typeof b) : b;
    };
    expect(sleepProblem(dual.ctx)).toBeNull();
    expect(sleep.canRun(dual.ctx)).toBe(true);
  });
});
