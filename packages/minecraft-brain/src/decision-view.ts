import type { JointGoal, State } from "@familiar/contracts";
import { TRUSTED_THRESHOLD, DISTRUST_THRESHOLD, type BondStore } from "@familiar/neuromodulators";
import { type MinecraftStateData, isMineableStone, isOre, isRipeCrop, isTreeLog } from "@familiar/minecraft";
import { isPerceived, minecraftDataOf } from "./read-state.js";

/** A partner's position or an unrelated landmark is not a resource request. */
export function jointResource(joint: JointGoal, nearby: MinecraftStateData["nearby"]) {
  if (!joint.target || (joint.topic !== "gather" && joint.topic !== "mine")) return;
  const kind = nearby.blocks.find(b => b.id === joint.target && isPerceived(b))?.type;
  if (kind && (isTreeLog(kind) || isRipeCrop(kind) || isOre(kind) || isMineableStone(kind))) return kind;
}

/** Read only the perception already selected for this reader. Prefer understood speech over duplicate transcripts. */
export function observations(view: State): string[] {
  const data = minecraftDataOf(view);
  if (!data) return [];
  const social = view.data.social as { jointGoal?: JointGoal; sharedTarget?: string; heard?: string[] } | undefined;
  const language = view.data.language as { heard?: string[] } | undefined;
  const joint = social?.jointGoal;
  const heard = language?.heard ?? social?.heard ?? data.nearby.spoken?.map((u) => `${u.speaker}: ${u.text}`) ?? [];
  const lines: string[] = [];
  if (joint) {
    // "Gather" can also mean meeting a peer. Name the object only when this reader perceives it.
    const kind = jointResource(joint, data.nearby);
    const object = kind ? " " + kind : "";
    lines.push(`Joint goal with ${joint.partner}: ${joint.topic}${object}${joint.target ? " at " + joint.target : ""}.`);
  }
  if (social?.sharedTarget && social.sharedTarget !== joint?.target) lines.push(`Shared attention: ${social.sharedTarget}.`);
  for (const speech of [...new Set(heard)].slice(-2)) lines.push(`Heard: ${JSON.stringify(speech.slice(0, 160))}`);
  return lines;
}

/** Long-lived obligations come from the bond store even after episodic memories fade. */
export function socialNotes(view: State, bonds: BondStore, self: string): string[] {
  const peers = minecraftDataOf(view)?.nearby.players ?? [];
  const now = view.timestamp;
  const lines: string[] = [];
  const pending = bonds.pendingObligationsOf(self, now);
  // A previous plan may still mention the delivery. Briefly state the new
  // balance even when the recipient is no longer in view.
  if (!pending.length && bonds.recentVerdicts(now - 120_000).some(v => v.subject === self && v.verdict === "kept_word")) {
    lines.push("I kept my word. I have no outstanding promises to deliver anything.");
  }
  for (const player of peers.slice(0, 4)) {
    if (!player.name) continue;
    const { trust, reciprocity, commitments } = bonds.get(player.name, now);
    const relation = trust >= TRUSTED_THRESHOLD ? "trusted" : trust < DISTRUST_THRESHOLD ? "low trust" : "";
    const balance = reciprocity > 0 ? "has helped me more" : reciprocity < 0 ? "I have helped more" : "";
    const note = [relation, balance].filter(Boolean).join(", ");
    if (note) lines.push(`${player.name}: ${note}.`);
    for (const c of commitments ?? []) {
      if (c.status === "pending" && c.dueAt >= now && c.promisee === self) pending.push(c);
    }
  }
  for (const c of pending.sort((a, b) => a.dueAt - b.dueAt).slice(0, 4)) {
    lines.push(`Promise: ${c.promisor} owes ${c.promisee} ${c.topic} in ${Math.ceil((c.dueAt - now) / 1000)}s.`);
  }
  return lines;
}

/** Last step before sending a remote action request. Keep the local workspace intact. */
export function decisionView(view: State): State {
  const data = minecraftDataOf(view);
  if (!data) return view;
  const { self, time, current, nearby, memory, told } = data;
  const body = {
    position: self.position, dimension: self.dimension, health: self.health, food: self.food,
    feels: (self as { feels?: string }).feels, foodItems: self.foodItems, heldItem: self.heldItem,
    bestWeapon: self.bestWeapon, inventory: self.inventory, inventoryFullPct: self.inventoryFullPct,
    distanceToBase: self.distanceToBase, biome: self.biome, enclosed: self.enclosed,
    ...(self.effects?.length && { effects: self.effects }), ...(self.freezing && { freezing: self.freezing }),
    ...(self.inWater && { inWater: true }), ...(self.air < 20 && { air: self.air }),
    ...(self.onFire && { onFire: true }), ...(self.inLava && { inLava: true }),
    ...(self.falling && { falling: true, landing: self.landing }), ...(self.inBlock && { inBlock: true }),
    ...(self.asleep && { asleep: true }), ...(self.locomotion?.stuck && { stuck: true }),
    ...(self.support?.edges && { edges: self.support.edges }), ...(self.lastHurt && { lastHurt: self.lastHurt }),
  };
  const { spoken: _spoken, players, ...around } = nearby;
  const visible = Object.fromEntries(Object.entries(around).filter(([, items]) => items?.length));
  if (players.length) visible.players = players.map(({ trauma, ...player }) => ({
    ...player, ...(trauma && { hurt: true }),
  }));
  const social = observations(view);
  return { ...view, data: { self: body, time, nearby: visible, current, ...(memory && { memory }), ...(told && { told }), ...(social.length && { social }) } };
}
