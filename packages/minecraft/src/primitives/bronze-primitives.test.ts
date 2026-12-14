import { describe, expect, it, vi } from "vitest";
import { Vec3 } from "vec3";
import type { Bot } from "mineflayer";
import type { Block, Entity } from "../mc-types.js";
import {
  doPlaceBookOnLectern,
  doReadLectern,
  doWriteBook,
  extractBookContents,
  MAX_BOOK_PAGE_CHARS,
  MAX_BOOK_PAGES,
} from "./book.js";
import {
  doEquipChestOnMount,
  doLeadEntity,
  doLoadCargo,
  doUnloadCargo,
  isCargoVehicleEntity,
  isPackAnimalEntity,
} from "./cargo.js";
import { doAnvilCombine, doLoadThermalStation, doSmith, doStonecut } from "./workstation.js";
import { fakeBot } from "./fake-bot.test-helper.js";

describe("Stage 4 body primitives — books & lecterns", () => {
  it("extracts book pages from Minecraft 1.21 components and legacy NBT JSON text", () => {
    const v121Written = {
      name: "written_book",
      components: [
        {
          type: "written_book_content",
          data: {
            title: { raw: "Civic Ledger" },
            author: "Alpha",
            pages: [{ raw: "TASK wall 10/64 stone_bricks" }, { raw: "CREDIT Alpha +12 copper" }],
          },
        },
      ],
    };
    expect(extractBookContents(v121Written)).toEqual({
      title: "Civic Ledger",
      author: "Alpha",
      pages: ["TASK wall 10/64 stone_bricks", "CREDIT Alpha +12 copper"],
    });

    const v121Writable = {
      name: "writable_book",
      components: { writable_book_content: { pages: [{ raw: "ORDER 32 brick -> 4 iron_ingot" }] } },
    };
    expect(extractBookContents(v121Writable)).toEqual({
      title: null,
      author: null,
      pages: ["ORDER 32 brick -> 4 iron_ingot"],
    });

    const legacyNbt = {
      name: "written_book",
      nbt: {
        value: {
          title: { value: "Old Charter" },
          author: { value: "Beta" },
          pages: { value: { value: ['{"text":"LAW granary credit"}'] } },
        },
      },
    };
    expect(extractBookContents(legacyNbt)).toEqual({
      title: "Old Charter",
      author: "Beta",
      pages: ["LAW granary credit"],
    });
  });

  it("reads an empty or populated lectern and closes the window cleanly, and writes/signs carried books", async () => {
    const fb = fakeBot({
      items: [{ name: "writable_book", type: 700, count: 1 }],
    });
    const bot = fb.ctx.bot;
    const emptyLectern = {
      name: "lectern",
      position: new Vec3(2, 63, 0),
      getProperties: () => ({ has_book: false }),
    } as unknown as Block;

    expect(await doReadLectern(bot, emptyLectern)).toEqual({
      itemName: null,
      title: null,
      author: null,
      pages: [],
      empty: true,
    });

    const fullLectern = {
      name: "lectern",
      position: new Vec3(2, 63, 0),
      getProperties: () => ({ has_book: true }),
    } as unknown as Block;

    const closeWindow = vi.fn(async () => {
      (bot as unknown as { currentWindow: unknown }).currentWindow = null;
    });
    const mockWin = {
      id: 77,
      slots: [
        {
          name: "writable_book",
          components: [{ type: "writable_book_content", data: { pages: [{ raw: "TASK canal 4/20" }] } }],
        },
      ],
    };
    Object.assign(bot, {
      closeWindow,
      openBlock: vi.fn(async () => {
        (bot as unknown as { currentWindow: unknown }).currentWindow = mockWin;
        return mockWin;
      }),
      writeBook: vi.fn(async () => {}),
      signBook: vi.fn(async () => {}),
      activateBlock: vi.fn(async () => {}),
    });

    const read = await doReadLectern(bot, fullLectern);
    expect(read).toEqual({
      itemName: "writable_book",
      title: null,
      author: null,
      pages: ["TASK canal 4/20"],
      empty: false,
    });
    expect(closeWindow).toHaveBeenCalledTimes(1);

    // Writing clamps page count & page length
    const longPages = Array.from({ length: MAX_BOOK_PAGES + 5 }, (_, i) => `${i}:${"x".repeat(MAX_BOOK_PAGE_CHARS + 20)}`);
    expect(await doWriteBook(bot, longPages)).toBe(true);
    const writeArgs = ((bot as unknown as { writeBook: ReturnType<typeof vi.fn> }).writeBook).mock.calls[0]!;
    expect(writeArgs[1]).toHaveLength(MAX_BOOK_PAGES);
    expect((writeArgs[1] as string[])[0]!.length).toBe(MAX_BOOK_PAGE_CHARS);

    expect(await doWriteBook(bot, ["Charter"], { sign: { title: "Town Law", author: "Alpha" } })).toBe(true);
    expect((bot as unknown as { signBook: ReturnType<typeof vi.fn> }).signBook).toHaveBeenCalledWith(expect.anything(), ["Charter"], "Alpha", "Town Law");

    expect(await doPlaceBookOnLectern(bot, emptyLectern)).toBe(true);
    expect((bot as unknown as { activateBlock: ReturnType<typeof vi.fn> }).activateBlock).toHaveBeenCalledWith(emptyLectern);
  });
});

describe("Stage 4 body primitives — industrial workstations", () => {
  it("loads a blast_furnace, cuts stone on a stonecutter, combines on an anvil, and smiths on a smithing_table", async () => {
    const fb = fakeBot({
      items: [
        { name: "raw_iron", type: 10, count: 8 },
        { name: "coal", type: 11, count: 4 },
        { name: "stone", type: 12, count: 16 },
        { name: "iron_pickaxe", type: 13, count: 1 },
        { name: "iron_ingot", type: 14, count: 3 },
        { name: "coast_armor_trim_smithing_template", type: 15, count: 1 },
        { name: "iron_chestplate", type: 16, count: 1 },
      ],
    });
    const bot = fb.ctx.bot;

    // 1. Blast furnace
    const furnaceWin = {
      id: 10,
      outputItem: () => ({ name: "iron_ingot", count: 2 }),
      takeOutput: vi.fn(async () => {}),
      putFuel: vi.fn(async () => {}),
      putInput: vi.fn(async () => {}),
    };
    const closeWindow = vi.fn(async () => {
      (bot as unknown as { currentWindow: unknown }).currentWindow = null;
    });
    Object.assign(bot, {
      closeWindow,
      openFurnace: vi.fn(async () => {
        (bot as unknown as { currentWindow: unknown }).currentWindow = furnaceWin;
        return furnaceWin;
      }),
    });
    const blast = { name: "blast_furnace", position: new Vec3(2, 63, 0) } as unknown as Block;
    const smeltRes = await doLoadThermalStation(bot, blast, { inputItem: "raw_iron", inputCount: 4, fuelItem: "coal", fuelCount: 2 });
    expect(smeltRes).toEqual({ loadedInput: 4, loadedFuel: 2, tookOutput: "iron_ingot" });
    expect(furnaceWin.putFuel).toHaveBeenCalledWith(11, null, 2);
    expect(furnaceWin.putInput).toHaveBeenCalledWith(10, null, 4);

    // 2. Stonecutter
    const clientWrite = vi.fn();
    const clickWindow = vi.fn(async () => {});
    const cutterWin = {
      id: 11,
      inventoryStart: 2,
      inventoryEnd: 38,
      slots: [null, { name: "stone_bricks", count: 4 }],
      deposit: vi.fn(async () => {}),
    };
    Object.assign(bot, {
      _client: { write: clientWrite },
      clickWindow,
      openBlock: vi.fn(async () => {
        (bot as unknown as { currentWindow: unknown }).currentWindow = cutterWin;
        return cutterWin;
      }),
    });
    const cutter = { name: "stonecutter", position: new Vec3(2, 63, 1) } as unknown as Block;
    const cutRes = await doStonecut(bot, cutter, "stone", 2, 4);
    expect(cutRes).toEqual({ output: "stone_bricks", inputConsumed: 4 });
    expect(clientWrite).toHaveBeenCalledWith("enchant_item", { windowId: 11, enchantment: 2 });
    expect(clickWindow).toHaveBeenCalledWith(1, 0, 1);

    // 3. Anvil
    const combine = vi.fn(async () => {});
    const anvilWin = { id: 12, combine, rename: vi.fn(async () => {}) };
    Object.assign(bot, {
      openAnvil: vi.fn(async () => {
        (bot as unknown as { currentWindow: unknown }).currentWindow = anvilWin;
        return anvilWin;
      }),
    });
    const anvil = { name: "anvil", position: new Vec3(2, 63, 2) } as unknown as Block;
    const anvilRes = await doAnvilCombine(bot, anvil, "iron_pickaxe", "iron_ingot");
    expect(anvilRes).toEqual({ combined: true, first: "iron_pickaxe", second: "iron_ingot" });
    expect(combine).toHaveBeenCalledTimes(1);

    // 4. Smithing table
    const transfer = vi.fn(async () => {});
    const smithWin = {
      id: 13,
      inventoryStart: 4,
      inventoryEnd: 40,
      slots: [null, null, null, { name: "iron_chestplate" }],
    };
    Object.assign(bot, {
      transfer,
      openBlock: vi.fn(async () => {
        (bot as unknown as { currentWindow: unknown }).currentWindow = smithWin;
        return smithWin;
      }),
    });
    const smithTable = { name: "smithing_table", position: new Vec3(2, 63, 3) } as unknown as Block;
    const smithRes = await doSmith(bot, smithTable, "coast_armor_trim_smithing_template", "iron_chestplate", "iron_ingot");
    expect(smithRes).toEqual({ output: "iron_chestplate" });
    expect(transfer).toHaveBeenCalledTimes(3);
  });
});

describe("Stage 4 body primitives — cargo vehicles & pack animals", () => {
  it("loads and unloads chest_boat, chest_minecart, and sneaks to open chested donkey inventory", async () => {
    const fb = fakeBot({
      items: [
        { name: "bread", type: 20, count: 16 },
        { name: "chest", type: 21, count: 1 },
        { name: "lead", type: 22, count: 1 },
      ],
    });
    const bot = fb.ctx.bot;
    const sneakStates: boolean[] = [];
    const origSetControl = bot.setControlState.bind(bot);
    bot.setControlState = ((control: Parameters<Bot["setControlState"]>[0], state: boolean) => {
      if (control === "sneak") sneakStates.push(state);
      origSetControl(control, state);
    }) as Bot["setControlState"];

    const stored: { name: string; type: number; count: number }[] = [];
    const cargoWin = {
      id: 30,
      containerItems: () => [...stored],
      deposit: vi.fn(async (type: number, _meta: unknown, count: number) => {
        stored.push({ name: "bread", type, count });
      }),
      withdraw: vi.fn(async (type: number, _meta: unknown, count: number) => {
        const idx = stored.findIndex((s) => s.type === type);
        if (idx >= 0) stored[idx]!.count -= count;
      }),
    };
    Object.assign(bot, {
      closeWindow: vi.fn(async () => {
        (bot as unknown as { currentWindow: unknown }).currentWindow = null;
      }),
      openEntity: vi.fn(async () => {
        (bot as unknown as { currentWindow: unknown }).currentWindow = cargoWin;
        return cargoWin;
      }),
      useOn: vi.fn(async () => {}),
    });

    const boat = { id: 1, name: "oak_chest_boat", position: new Vec3(2, 63, 0), height: 0.6 } as unknown as Entity;
    const cart = { id: 2, name: "chest_minecart", position: new Vec3(2, 63, 1), height: 0.7 } as unknown as Entity;
    const donkey = { id: 3, name: "donkey", position: new Vec3(2, 63, 2), height: 1.4 } as unknown as Entity;

    expect(isCargoVehicleEntity(boat)).toBe(true);
    expect(isCargoVehicleEntity(cart)).toBe(true);
    expect(isCargoVehicleEntity(donkey)).toBe(true);
    expect(isPackAnimalEntity(boat)).toBe(false);
    expect(isPackAnimalEntity(donkey)).toBe(true);

    // Load into chest_boat (no sneak needed)
    expect(await doLoadCargo(bot, boat, [{ name: "bread", count: 12 }])).toEqual({ bread: 12 });
    expect(sneakStates).toEqual([]);

    // Unload from donkey (sneak toggled true then false!)
    expect(await doUnloadCargo(bot, donkey)).toEqual({ bread: 12 });
    expect(sneakStates).toEqual([true, false]);

    // Equip chest and attach lead on donkey
    expect(await doEquipChestOnMount(bot, donkey)).toBe(true);
    expect(await doLeadEntity(bot, donkey)).toBe(true);
  });
});
