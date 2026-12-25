import { describe, expect, it } from "vitest";
import { dominant, gini, persistence, persistentRole, settlement, transfers } from "../scripts/community-evidence.ts";

describe("three-day community outcomes", () => {
  it("measures distribution separately from total supply", () => {
    expect(gini([6,6,6])).toBe(0);
    expect(gini([18,0,0])).toBeCloseTo(2/3);
    expect(gini([0,0,0])).toBeNull();
    expect(gini([7,5,6])).toBeCloseTo(2/27);
  });

  it("counts only the net transfer to a different recipient", () => {
    const a = { name:"A", start:{emerald:1}, end:{}, dropped:{emerald:48}, picked:{emerald:47}, tossed:["emerald"] };
    const b = { name:"B", start:{}, end:{emerald:1}, dropped:{}, picked:{emerald:1}, tossed:[] };
    expect(transfers([a,b],new Set())).toEqual([{ from:"A",to:"B",item:"emerald",amount:1 }]);
    expect(transfers([a,b],new Set(["emerald"]))).toEqual([]);
    expect(transfers([a,{ ...b, picked:{} }],new Set())).toEqual([]);
    expect(transfers([a,{ ...b, name:"A" }],new Set())).toEqual([]);
    expect(transfers([{ ...a, tossed:[] },b],new Set())).toEqual([]);
    expect(transfers([a,b,{ ...a, name:"C" }],new Set())).toEqual([]);
    expect(transfers([{ ...a, picked:a.dropped, end:a.start },b],new Set())).toEqual([]);
  });

  it("does not mistake the initial assembly, drifting near the edge or continuous presence for a return", () => {
    const sample = (xs: number[]) => settlement(xs.map(x => ({ x,z:0 })));
    expect(sample([0,3,4,6,7,5,3]).returns).toBe(0);
    expect(sample([0,7,9,6,4,0,0,8,8,1])).toEqual({ inside:5,returns:2,samples:10 });
  });

  it("requires repeated work and a stable majority across days for a specialist", () => {
    const harvest = { harvest:3, storage:1 };
    expect(dominant({harvest:1})).toBeUndefined();
    expect(dominant({harvest:2, storage:2})).toBeUndefined();
    expect(persistentRole([harvest,{}])).toBeUndefined();
    expect(persistentRole([harvest,{storage:3}])).toBeUndefined();
    expect(persistentRole([harvest,{},harvest])).toBe("harvest");
    expect(persistentRole([harvest,{storage:3},harvest])).toBeUndefined();
  });

  it("checks causality, transmission to a newcomer, retention and actual two-way reunion", () => {
    const word = "lumalo";
    const greet = (speaker:string, to:string, at:number) =>
      ({speaker,to,word,at,heard:[{by:to,at:at+1}]});
    const absence = { turns:[greet("Lark","Finch",4),greet("Pip","Lark",6),greet("Finch","Pip",8)], recall:{Finch:word} };
    const reunion = { turns:[greet("Wren","Pip",10),greet("Pip","Wren",12),greet("Finch","Pip",14)],
      recall:{Pip:word,Wren:word,Finch:word} };
    expect(persistence(undefined,absence,reunion)).toBeNull();
    expect(persistence(word,absence,reunion)).toMatchObject({ survived:true,unprompted:true,adoptionMs:3 });
    expect(persistence(word,{ ...absence,recall:{} },reunion)?.survived).toBe(false);
    expect(persistence(word,absence,{ ...reunion,turns:reunion.turns.slice(0,2) })?.survived).toBe(false);
    for (const delay of [0,-1]) {
      absence.turns[0]!.heard[0]!.at = 8-delay;
      expect(persistence(word,absence,reunion)).toMatchObject({ exposed:true,adoptionMs:delay,adopted:false,survived:false });
    }
    absence.turns[0]!.heard[0]!.at = 5;
    const simultaneous = { ...reunion, turns:[greet("Finch","Wren",9), ...reunion.turns] };
    expect(persistence(word,absence,simultaneous)).toMatchObject({ survived:true,unprompted:false });
    reunion.turns[1]!.heard = [];
    expect(persistence(word,absence,reunion)).toMatchObject({ returned:true,exchange:false,survived:false });
  });
});
