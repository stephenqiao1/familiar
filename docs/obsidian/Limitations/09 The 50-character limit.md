---
tags:
  - familiar/limitations
---

# The 50-character limit

[[Start Here]] · Limitations 9/9 · [[Familiar Atlas.canvas|Visual atlas]]

![Which bots missed a food response deadline?](Figures/familiar-L9.svg)

> [!question]- Why can’t we attribute the jump between 25 and 50 solely to population?
> The provider setup also changed. The 50-character results used scripted HTTP. Event timing includes server command delivery as well as observation and response.

## Task 30 remains partial

**25 is the largest paid population measured so far.** Even there, several characters missed the response budget. The [population comparison](../../../docs/population.md) used Jev and GPT-4.1 mini to exercise both worker paths. The [default live policy](../../../docs/gameplay.md) has a different workload.

| Population and stage | Character runs | What happened |
| --- | --- | --- |
| 3, 10 and 25 combined, paid | 456 | All held eight logs. Nine missed a food deadline. Three traces stalled during tinkering |
| 25 alone, paid subset | 300 | Eight missed a food deadline, two took damage and one stopped deciding near the end |
| 50 in one dense arena, scripted HTTP | 600 | All held eight logs. 545 missed at least one food deadline |
| 50 in five camps, scripted HTTP | 200 | 97 missed a deadline on the one tested seed |

The counts combine configurations and repeated worlds. A row with 600 character runs represents four configurations across three seeds with 50 characters at once. The 25-character row is already included in the paid total.

## What the comparison leaves unresolved

At 25, pacing reduced decisions by 9.9% while observations rose 15.6% against the short-wait worker. Both used roughly eight client and launcher CPU cores. The paid estimate of about $4.43 covers reported usage only. There were 163 missing receipts and 130 forced stops after scoring.

The 1.5-second food deadline starts before the server command. It includes command delivery, observation and response. The next measurement should timestamp those boundaries separately. Investigate interrupted crafting and check why neighbours damaged fleeing characters. Keep shared workers and pacing opt-in. Paid escalation stopped at the local resource limit. There is no paid result for 50.

[Run data](../../../docs/population.csv) · [Per-character data](../../../docs/population-bots.csv) · [Tracker](../../../docs/roadmap.md) · [[01 What a faster harvest can hide]]

---

**Same topic** · [[09 Why crowds are expensive]] · [[09 Workers, budgets and pacing]]
