import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRecipeBook, createThermalBook } from "@familiar/minecraft";
import { afterEach, expect, it, vi } from "vitest";
import { createImitation } from "./imitation.js";
import * as storage from "./memory-store.js";

const peer = { id: "entity:2", type: "player", name: "Kim", seen: true, dist: 8, heldItem: "bread" };
const table = { type: "crafting_table", dist: 10, id: "pos:10,63,0" };
const furnace = { ...table, type: "furnace" };

afterEach(() => vi.restoreAllMocks());

it("can pass on a demonstrated recipe after the inventor's notebook is gone", async () => {
  const dir = await mkdtemp(join(tmpdir(), "familiar-imitation-"));
  const file = (name: string) => join(dir, name + ".json");
  vi.spyOn(storage, "knownRecipesFile").mockImplementation(file);
  try {
    const inventor = createRecipeBook();
    const recipe = { output: "spruce_planks", size: 2 as const, grid: ["spruce_log", null, null, null],
      makes: 4, template: "single" as const, learnedBy: "tinker" as const, discoveredAt: 0 };
    inventor.record(recipe);
    inventor.record({ ...recipe, output: "oak_planks", grid: ["oak_log", null, null, null] });
    await storage.saveKnownRecipes(inventor, file("Kim"));

    for (const [teacher, student] of [["Kim", "Ann"], ["Ann", "Lee"]] as const) {
      const observe = createImitation(student, createRecipeBook(), createThermalBook());
      observe({ players: [{ ...peer, name: teacher, heldItem: recipe.output }], blocks: [] }, 0);
      await vi.waitFor(async () => expect((await storage.loadKnownRecipes(file(student))).count()).toBe(1));
      await rm(file(teacher));
      const saved = await storage.loadKnownRecipes(file(student));
      expect(saved.list()).toEqual([expect.objectContaining({ ...recipe, learnedBy: "observed",
        ingredients: { spruce_log: 1 }, discoveredAt: expect.any(Number) })]);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it("checks a continuous demonstration once, retries a late save and reacts to changes immediately", () => {
  const read = vi.spyOn(storage, "loadKnownRecipes").mockResolvedValue(createRecipeBook());
  const heat = vi.spyOn(storage, "loadKnownTransforms").mockResolvedValue(createThermalBook());
  const observe = createImitation("Ann", createRecipeBook(), createThermalBook());
  const scene = { players: [peer], blocks: [furnace] };
  for (let now = 0; now < 2000; now += 100) observe(scene, now);
  expect(read).toHaveBeenCalledTimes(1);
  expect(heat).toHaveBeenCalledTimes(1);
  observe(scene, 2000);
  expect(read).toHaveBeenCalledTimes(2);
  observe({ ...scene, players: [{ ...peer, heldItem: "brick" }] }, 2100);
  expect(heat).toHaveBeenCalledTimes(3);
  observe({ ...scene, players: [{ ...peer, seen: false }, { ...peer, dist: 9 }] }, 2200);
  expect(read).toHaveBeenCalledTimes(3);
  observe({ ...scene, players: [{ ...peer, heldItem: "brick" }] }, 2300);
  expect(read).toHaveBeenCalledTimes(4);
});

it("learns a three-wide recipe as soon as a table comes into range", async () => {
  const book = createRecipeBook();
  book.record({ output: "bread", size: 3, grid: ["wheat", "wheat", "wheat", null, null, null, null, null, null], makes: 1, template: "row", learnedBy: "tinker", discoveredAt: 0 });
  const read = vi.spyOn(storage, "loadKnownRecipes").mockResolvedValue(book);
  const save = vi.spyOn(storage, "saveKnownRecipes").mockResolvedValue();
  const recipes = createRecipeBook();
  const observe = createImitation("Ann", recipes, createThermalBook());
  observe({ players: [peer], blocks: [] }, 0);
  await Promise.resolve();
  expect(recipes.has("bread")).toBe(false);
  observe({ players: [peer], blocks: [table] }, 100);
  await Promise.resolve();
  expect(recipes.get("bread")?.learnedBy).toBe("observed");
  expect(save).toHaveBeenCalledWith(recipes, storage.knownRecipesFile("Ann"));
  observe({ players: [peer], blocks: [table] }, 3000);
  expect(read).toHaveBeenCalledTimes(2);
});
