import type { MemoryStore } from "@familiar/memory";
import { rememberSocial } from "./memories.js";
import type { ObservedAction, Social, SocialUtterance, State, Workspace } from "@familiar/contracts";
import { isHearth, type MinecraftStateData, type Relation, type Senses } from "@familiar/minecraft";
import { DISTRUST_THRESHOLD, TRUSTED_THRESHOLD, type BondStore, type OxytocinMoment, type SocialAct } from "@familiar/neuromodulators";
import type { RawPeer, TpjInput, TpjRegionOptions } from "@familiar/region-tpj";
import { isPerceived, minecraftDataOf } from "./read-state.js";

/**
 * Who a player is to the bot, from its bond with them: the one place a bond becomes a relation.
 * The encoder writes it into the state as the player's kind, so nothing downstream works it out
 * again (or is left with the bare word "player"). One with no name or no bond is a stranger.
 */
export function relationFrom(bonds: Pick<BondStore, "get">): (name: string | undefined, now?: number) => Relation {
  return (name, now) => {
    if (!name) return "stranger";
    const { trust } = bonds.get(name, now);
    return trust >= TRUSTED_THRESHOLD ? "campmate" : trust < DISTRUST_THRESHOLD ? "rival" : "stranger";
  };
}

const HEARTH_DIST = 6;
const WARM_BLOCK_LIGHT = 12;

function peerNameOf(p: MinecraftStateData["nearby"]["players"][number]): string {
  return p.name ?? p.id;
}

function perceivedPlayersOf(d: MinecraftStateData): MinecraftStateData["nearby"]["players"] {
  const spoken = d.nearby.spoken ?? [];
  return d.nearby.players.filter((p) => isPerceived(p) || spoken.some((u) => u.speaker === peerNameOf(p)));
}

/** True when standing beside a lit campfire or in warm artificial hearth light at night with shelter/peers. */
export function atHearthOf(d: MinecraftStateData): boolean {
  if (d.nearby.blocks.filter(isPerceived).some((b) => isHearth(b.type) && b.dist <= HEARTH_DIST)) return true;
  return d.time.isNight && (d.time.blockLight ?? 0) >= WARM_BLOCK_LIGHT && perceivedPlayersOf(d).some((p) => p.dist <= HEARTH_DIST);
}

/** An identified pickup can settle only one live promise and earn credit once. */
export function confirmGift(bonds: BondStore, self: string, recipient: string, id: string, topic: string, now: number) {
  const settled = bonds.fulfillRestitution(self, topic, now, recipient, id) ??
    bonds.fulfillPromise(self, topic, now, recipient, id);
  if (settled) bonds.recordAct(recipient, "shared", now);
  return settled;
}

/** Translates a Minecraft workspace tick into `OxytocinMoment` (co-presence, hearth synchrony, and social acts). */
export function playerOxytocinMoment(bonds: BondStore, observer?: { memory: MemoryStore; self: string }): (ws: Workspace) => OxytocinMoment {
  let lastShareEventAt = 0;
  let lastBetrayalAt = 0;

  return (ws) => {
    const d = minecraftDataOf(ws.state);
    if (!d) return { peers: [], atHearth: false };

    const now = ws.state.timestamp;
    const atHearth = atHearthOf(d);
    const myFocus = d.self.gaze.id ?? ws.attended?.id ?? null;
    const players = perceivedPlayersOf(d);

    const peers = players.map((p) => ({
      name: peerNameOf(p),
      dist: p.dist,
      synchrony: atHearth || (myFocus !== null && p.lookingAt === myFocus),
    }));

    const acts: { peer: string; act: SocialAct }[] = [];

    // 1. Completed `share_food` or camp `deposit_items` near campmates -> positive sharing bond.
    for (const ev of ws.recentEvents) {
      if (ev.skill === "share_food" && ev.type === "done" && ev.timestamp > lastShareEventAt) {
        lastShareEventAt = ev.timestamp;
        const target = ev.aimedAt ?? ev.target;
        const recipient = target ? players.find((p) => p.id === target || `player:${p.name}` === target) : players[0];
        if (!recipient) continue;
        const peer = peerNameOf(recipient);
        const item = ev.changes?.shared;
        if (observer && typeof item === "string") {
          rememberSocial(observer.memory, ws.state, observer.self, `offered ${item} to`, peer, true, ev.timestamp);
        }
        // Retrying the same uncollected gift must not build trust. The
        // collection callback credits the recipient once, even out of sight.
        if (ev.changes?.awaitingReceipt === true) continue;
        acts.push({ peer, act: "shared" });
        if (observer && typeof item === "string") {
          bonds.fulfillRestitution(observer.self, item, ev.timestamp, peer) ??
            bonds.fulfillPromise(observer.self, item, ev.timestamp, peer) ??
            (ev.changes?.foodGift === true && bonds.fulfillPromise(observer.self, "food", ev.timestamp, peer));
        }
      } else if (ev.skill === "deposit_items" && ev.type === "done" && ev.timestamp > lastShareEventAt) {
        const campPeers = players.filter((p) => p.dist <= 16);
        if (campPeers.length > 0) {
          lastShareEventAt = ev.timestamp;
          for (const cp of campPeers) acts.push({ peer: peerNameOf(cp), act: "shared" });
        }
      }
    }

    // Offers remain available to language and joint attention. Only a
    // witnessed exchange can credit a receipt to the speaker.
    // 2. Attacked by a player -> sharp parochial trust drop ("betrayed").
    const hurt = d.self.lastHurt;
    if (hurt && hurt.msAgo <= 1500 && hurt.by) {
      const hurtAt = now - hurt.msAgo;
      if (hurtAt > lastBetrayalAt + 1000) {
        const attacker = players.find((p) => p.id === hurt.by);
        if (attacker) {
          lastBetrayalAt = hurtAt;
          const peer = peerNameOf(attacker);
          acts.push({ peer, act: "betrayed" });
          if (observer) rememberSocial(observer.memory, ws.state, peer, "hurt", observer.self, false, hurtAt);
        }
      }
    }

    return { peers, atHearth, ...(acts.length ? { acts } : {}) };
  };
}

export interface PlayerTpjExtras {
  lastSideLook?: TpjInput["lastSideLook"];
  /** Live perceptual event tracker for mirror-observed peer actions. */
  senses?: Pick<Senses, "peerActions">;
  /** Developmental maturity of `self` in `[0, 1]` (`0` = newborn juvenile, `1` = experienced elder). */
  maturity?: () => number;
}

/**
 * Pure observable distress estimator for a perceived peer (`0..1`, zero private server health/hunger reads!):
 * combines visible `trauma` (`entityHurt`, relieved by `entityEat`), nearby hostile threats closing on the peer,
 * spoken help/hunger words, and alloparental sensitivity when an experienced elder sees a bare-handed novice.
 */
export function inferObservablePeerDistress(
  d: MinecraftStateData,
  p: MinecraftStateData["nearby"]["players"][number],
  selfMaturity = 0.5,
): { distress: number; novice: boolean } {
  const peerName = peerNameOf(p);
  const trauma = p.trauma ?? 0;
  const hostilePressingPeer = d.nearby.mobs.some((m) => m.hostile && m.dist <= Math.max(6, p.dist + 4));
  const spokenHelp = (d.nearby.spoken ?? []).some(
    (u) => u.speaker === peerName && /\b(help|hurt|hungry|starving|food|danger)\b/i.test(u.text),
  );
  const selfEquipped =
    d.self.bestWeapon !== null ||
    d.self.foodItems >= 2 ||
    Object.keys(d.self.inventory).some((k) => k.endsWith("_pickaxe") || k.endsWith("_axe"));
  const peerBare = !p.heldItem && (p.armorPieces ?? 0) === 0;
  const novice = selfMaturity >= 0.3 && selfEquipped && peerBare;

  let distress = trauma;
  if (hostilePressingPeer && (peerBare || trauma > 0)) distress = Math.max(distress, 0.65);
  if (spokenHelp) distress = Math.min(1, distress + 0.55);
  if (novice) distress = Math.max(distress, 0.42);
  return { distress: Math.round(Math.min(1, distress) * 1000) / 1000, novice };
}

/** Translates Minecraft state + `BondStore` into `@familiar/region-tpj` inputs each tick. */
export function playerTpj(bonds: BondStore, extras: PlayerTpjExtras = {}): Pick<TpjRegionOptions, "read" | "inputs"> {
  return {
    inputs(ws) {
      const d = minecraftDataOf(ws.state);
      // Observed actions require a trusted actor in the current peer list.
      return !d || d.nearby.players.length || d.nearby.spoken?.length ? null : [atHearthOf(d)];
    },
    read(ws): TpjInput | null {
      const d = minecraftDataOf(ws.state);
      if (!d) return null;
      const now = ws.state.timestamp;
      const selfMat = extras.maturity?.() ?? 0.5;
      const juvenile = Math.max(0, 1 - selfMat);
      const players = perceivedPlayersOf(d);
      const peers: RawPeer[] = players.map((p) => {
        const name = peerNameOf(p);
        const bond = bonds.get(name, now);
        const { distress, novice } = inferObservablePeerDistress(d, p, selfMat);
        return {
          id: p.id,
          name,
          dist: p.dist,
          lookingAt: p.lookingAt ?? null,
          holding: p.heldItem ?? null,
          trust: bond.trust,
          familiarity: bond.familiarity,
          ...(distress > 0 ? { distress } : {}),
          ...(novice ? { novice: true } : {}),
        };
      });
      const utterances: SocialUtterance[] = (d.nearby.spoken ?? []).map((u) => ({
        speaker: u.speaker,
        words: u.text.split(/\s+/),
        pointingAt: u.pointingAt,
        at: u.at,
      }));
      const observedActions: ObservedAction[] = (extras.senses?.peerActions?.(now) ?? []).map((a) => ({ ...a }));
      return {
        myFocus: d.self.gaze.id ?? ws.attended?.id ?? null,
        lastSideLook: extras.lastSideLook,
        peers,
        atHearth: atHearthOf(d),
        utterances,
        ...(observedActions.length > 0 ? { observedActions } : {}),
        imitationGain: Math.round((1 + 0.8 * juvenile) * 100) / 100,
      };
    },
  };
}

/** Attaches compact social/mindreading context onto a deciding layer's thalamic view when active. */
export function withSocial(view: State, social: Social | null, strength: number): State {
  const data = minecraftDataOf(view);
  if (!data || !social || strength <= 0) return view;
  if (social.peers.length === 0 && social.heard.length === 0 && !social.atHearth && !social.jointGoal) return view;
  const summary: Record<string, unknown> = {
    line: social.line,
    ...(social.sharedTarget ? { sharedTarget: social.sharedTarget } : {}),
    ...(social.jointGoal ? { jointGoal: social.jointGoal } : {}),
    ...(social.careDemand !== undefined && social.careDemand > 0 ? { careDemand: social.careDemand } : {}),
    ...(social.observedActions && social.observedActions.length > 0 ? { observedActions: social.observedActions } : {}),
    ...(social.heard.length ? { heard: social.heard.map((u) => `${u.speaker}: ${u.words.join(" ")}`) } : {}),
  };
  return { ...view, data: { ...view.data, social: summary } };
}
