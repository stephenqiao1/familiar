---
tags:
  - familiar/theory
---

# Why crowds are expensive

[[Start Here]] · Theory 9/9 · [[Familiar Atlas.canvas|Visual atlas]]

![5× the crowd, about 27× the pairs](Figures/familiar-T9.svg)

> [!question]- What do the lines and gold dot represent?
> One highlighted observer could see every other character. Multiply that count by all observers to get the upper bound. Real visibility can be much lower.

One character can afford to look around often. Fifty characters looking at one another may spend much of their time processing the same crowd.

## Three costs grow differently

- **Individual work** includes maintaining needs, reading inventory and executing movement. Even isolated characters incur it.
- **Interactions** depend on who is nearby. If everyone could observe everyone else, 10 characters would have 90 directed observer–neighbour pairs. At 50 there would be 2,450. Those counts illustrate potential interactions. Actual work depends on visibility and implementation.
- **Waiting** depends on simultaneous demand. Fifty characters can be quiet for a minute and still overload one queue when a threat appears.

**Throughput** asks how many jobs finish. **Latency** asks how long one event takes to reach a useful response. A worker can improve throughput by waiting to group requests while making the first character wait longer.

## Why the slowest responses matter

Suppose 49 characters notice a missing food supply immediately and one takes ten seconds. A typical response looks good. The isolated character still fails. Count misses against a fixed deadline, then inspect which characters missed it and whether they were near each other.

**Design exercise.** Compare one settlement with five smaller camps at the same total population. What changes besides CPU? Contact opportunities, knowledge transfer and alert propagation can all change. See [[07 From imitation to culture]] before treating a different layout as the same society.

[Population protocol](../../../docs/population.md) · [Group timing](../../../docs/group-pacing.md)

---

**Same topic** · [[09 Workers, budgets and pacing]] · [[09 The 50-character limit]]
