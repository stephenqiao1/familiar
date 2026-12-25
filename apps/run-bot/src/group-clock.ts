import type { ChildProcess } from "node:child_process";
import type { State } from "@familiar/contracts";
import type { MinecraftStateData } from "@familiar/minecraft";
import { unsafeForGathering } from "@familiar/minecraft-brain";
import { sameInventory } from "./commitment.js";

// Lower values have priority. These affect deliberation only. The safety
// monitor, world simulation and skill executor keep their own clocks.
const NORMAL = 1, DISTANT = 2, IDLE = 3;
const HEARTBEAT = 1000;
const STALE = 3 * HEARTBEAT;
type Report = { pace: number; peers: string[] };
type Member = Report & { at: number; send(rate: number): void; last: number };

// Connected neighbours share the fastest rate requested by any member.
// The launcher receives roster names only, never locations or observations.
export class GroupClock {
  private members = new Map<string, Member>();

  attach(child: ChildProcess, name: string) {
    const member: Member = {
      pace: NORMAL, peers: [], at: -Infinity, last: 0,
      send: groupRate => {
        if (child.connected) child.send({ groupRate }, error => {
          if (error && child.connected) child.disconnect();
        });
      },
    };
    this.members.set(name, member);
    const receive = (m: Report) => {
      if (![NORMAL, DISTANT, IDLE].includes(m?.pace) || !Array.isArray(m.peers)) return;
      member.peers = m.peers;
      member.pace = m.pace;
      member.at = Date.now();
      this.refresh(member);
    };
    child.on("message", receive);
    child.once("disconnect", () => {
      child.off("message", receive);
      this.members.delete(name);
      this.refresh();
    });
  }

  private refresh(sender?: Member) {
    const now = Date.now();
    const links = new Map<Member, Set<Member>>();
    for (const m of this.members.values()) links.set(m, new Set());
    for (const m of this.members.values()) for (const name of m.peers) {
      const peer = this.members.get(name);
      if (peer) {
        links.get(m)!.add(peer);
        links.get(peer)!.add(m);
      }
    }
    for (const first of links.keys()) {
      let rate = IDLE;
      const group = new Set([first]);
      for (const m of group) {
        if (now - m.at >= STALE || m.peers.some(p => !this.members.has(p))) rate = NORMAL;
        rate = Math.min(rate, m.pace);
        for (const peer of links.get(m)!) group.add(peer);
        links.delete(m);
      }
      for (const m of group) {
        if (m === sender || rate !== m.last) m.send(rate);
        m.last = rate;
      }
    }
  }
}

export function localPace(data: MinecraftStateData, danger: boolean, due: number, now: number) {
  const { self: s, nearby: n, current } = data;
  if (danger || s.health <= 10 || s.food <= 10 || s.air < 20 || s.onFire || s.inLava || s.inWater ||
      s.falling || s.freezing > 0 || s.displaced || s.pushed || s.locomotion.stuck ||
      (n.hazards.length > 0 && unsafeForGathering(data)) || n.mobs.some(m => m.hostile) ||
      n.spoken?.length || n.heard.some(h => h.type !== "sound" || h.loudness > 0.4 ||
        (h.dist <= 2 && (h.msAgo ?? 0) <= 500)) ||
      n.sudden.some(c => c.what === "looming") || due - now <= 1500) return NORMAL;
  return s.locomotion.moving || (current && current.skill !== "idle") || Number.isFinite(due) ? DISTANT : IDLE;
}

export function changedWhileSlow(before: State, after: State, normalMs = 0) {
  const a = before.data as unknown as MinecraftStateData, b = after.data as unknown as MinecraftStateData;
  // A skill we just started is already executing. Its completion matters.
  // Batch intermediate crafting changes up to the ordinary decision interval.
  return a.self.health !== b.self.health || a.self.food !== b.self.food || a.self.air !== b.self.air ||
    a.self.asleep !== b.self.asleep || a.self.dimension !== b.self.dimension || a.self.deaths !== b.self.deaths ||
    a.time.isNight !== b.time.isNight || a.time.isRaining !== b.time.isRaining ||
    a.self.foodItems !== b.self.foodItems || (!!a.current && !b.current) ||
    ((normalMs === 0 || after.timestamp - before.timestamp >= normalMs) && !sameInventory(a.self.inventory, b.self.inventory)) ||
    b.nearby.players.some(p => !a.nearby.players.some(q => q.id === p.id));
}

/** Use fresh local evidence immediately, even if the launcher is delayed. */
export function groupPacing(roster: string[]) {
  const members = new Set(roster);
  let local = NORMAL, group = NORMAL, received = -Infinity;
  let sent = -Infinity, previous = "";
  let scheduled = NORMAL;
  let regularMs = 0;
  process.on("message", (m: { groupRate: number }) => {
    if (![NORMAL, DISTANT, IDLE].includes(m?.groupRate)) return;
    group = m.groupRate;
    received = Date.now();
  });
  process.channel?.unref();
  const rate = () => process.connected && Date.now() - received < STALE ? Math.min(local, group) : NORMAL;
  return {
    observe(pace: number, nearby: string[]) {
      const now = Date.now();
      const peers = nearby.filter(name => members.has(name)).sort();
      // Anyone outside this launch (including another launcher) is an observer.
      local = peers.length === nearby.length ? pace : NORMAL;
      const key = local + "/" + peers.join(",");
      if (!process.connected || (key === previous && now - sent < HEARTBEAT)) return;
      previous = key;
      sent = now;
      process.send!({ pace: local, peers }, error => { if (error) received = -Infinity; });
    },
    interval(normalMs: number) {
      regularMs = normalMs;
      scheduled = normalMs < 400 ? NORMAL : rate();
      return scheduled * normalMs;
    },
    wake(before: State, after: State) {
      if (scheduled === NORMAL) return false;
      const current = rate();
      return current === NORMAL || (current < scheduled && after.timestamp - before.timestamp >= regularMs) ||
        changedWhileSlow(before, after, regularMs);
    },
    rate,
  };
}
