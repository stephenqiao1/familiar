# Stage 3: Neolithic — Permanent Architecture, Domestication, Ceramics/Textiles, Capital Rationing & Villages

Stage 3 (`@familiar/track-staged`) implements all five Neolithic civilizational pillars using general physical rules, declarative state-diffing, and exogram-driven norms rather than hardcoded blueprints:

1. **Permanent Architecture (`architecture.ts`)**:
   - `computeSiteGradePlan` + `grade_site`: Median-elevation ($y^*$) cut-and-fill pad grading with best carried shovel/pickaxe and earth/stone fill.
   - `planMultiRoomBuilding` + `diffBuildingPlan` + `construct_building`: Parametric 2-room dwellings and communal granaries (`width >= 7, length >= 5, wallHeight >= 3`) with durable masonry/plank foundations, timber-framed corners, interior partition + doorway, hinged `*_door`, `*_trapdoor` window shutters, overhead `*_slab`/`*_stairs` roof, indoor hearth/bed/carpet room, dry cellar (`barrel`, `chest`, `decorated_pot`), and automatic creeper-breach repair.
2. **Domestication & Land Engineering (`cultivate.ts`, `husbandry.ts`)**:
   - `cultivate`: Brush clearing for wild `wheat_seeds`, vanilla `ChebyshevDist <= 4` irrigation (riverbank selection, ditch cutting, or `water_bucket` well), `*_hoe` tilling, crop planting/harvesting/replanting, `composter -> bone_meal` recycling, and woodlot `*_sapling` replanting.
   - `tend_herd`: Parametric fenced pastures (`*_fence` / `*_wall` + `*_fence_gate`), fodder luring, adult breeding pairs, non-lethal `shears` wool / `bucket` milk / `egg` harvesting, and surplus-only culling above `MIN_BREEDING_HERD_FLOOR = 4`.
3. **Container, Ceramic & Textile Crafts (`tinker-templates.ts`, `thermal-book.ts`)**:
   - Zero-knowledge furnace firing (`clay_ball -> brick`, `clay -> terracotta`) and geometric tinkering (`decorated_pot`, `packed_mud`, `mud_bricks`, `bricks`, `white_wool` from 4 `string`, `*_carpet`, `loom`, `*_banner`, plant dyes, `hay_block`, `barrel`, `composter`).
4. **Delayed-Return Economy & Protected Capital (`capital.ts`, `delayed-sites.ts`)**:
   - Managed `crop_field`, `pasture`, and `woodlot` sites in `DelayedSiteStore`, prefrontal `capitalReserve` (`8` seeds/tubers, `4` saplings) spared from `eat` unless starving (`food <= 6`), `isProtectedLivestock` sparing breeding pairs (`<= 4`) from `attack`, plus `9 wheat -> hay_block` compaction and `decorated_pot` grain storage.
5. **Permanent Villages, Property Norms & Collective Works (`polity.ts`)**:
   - Exogram `*_sign` ownership classification (`"<owner> chest|house|pen"` private vs. `"village granary|shared"` communal), norm-violation tracking in `BondStore` (`"<peer> broke rule"`, `"return <item>"`), trade refusal until restitution (`"restored_rule"`), and `maintain_village` (shared perimeter palisade, interior lighting `blockLight >= 8`, and trampled-farmland repair).
