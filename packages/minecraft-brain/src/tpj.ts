import type { Social, SocialUtterance, State, Workspace } from "@familiar/contracts";
import { isHearth, type MinecraftStateData } from "@familiar/minecraft";
import type { BondStore, OxytocinMoment, SocialAct } from "@familiar/neuromodulators";
import type { RawPeer, TpjInput, TpjRegionOptions } from "@familiar/region-tpj";
import { isPerceived, minecraftDataOf } from "./read-state.js";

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

/** Translates a Minecraft workspace tick into `OxytocinMoment` (co-presence, hearth synchrony, and social acts). */
export function playerOxytocinMoment(bonds: BondStore): (ws: Workspace) => OxytocinMoment {
  let lastShareEventAt = 0;
  let lastBetrayalAt = 0;
  let lastReceivedAt = 0;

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

    // 1. Completed `share_food` skill -> positive sharing bond with target peer.
    for (const ev of ws.recentEvents) {
      if (ev.skill === "share_food" && ev.type === "done" && ev.timestamp > lastShareEventAt) {
        lastShareEventAt = ev.timestamp;
        const targetPeer = players.find((p) => p.id === ev.target || `player:${p.name}` === ev.target) ?? players[0];
        if (targetPeer) acts.push({ peer: peerNameOf(targetPeer), act: "shared" });
      }
    }

    // 2. Heard a nearby peer offer food ("share food") close by -> positive received/generosity bond.
    for (const u of d.nearby.spoken ?? []) {
      if (u.at > lastReceivedAt && /\bshare\b/i.test(u.text) && /\b(food|meat|bread)\b/i.test(u.text)) {
        const giver = players.find((p) => p.name === u.speaker && p.dist <= 6);
        if (giver) {
          lastReceivedAt = u.at;
          acts.push({ peer: peerNameOf(giver), act: "received" });
        }
      }
    }

    // 3. Attacked by a player -> sharp parochial trust drop ("betrayed").
    const hurt = d.self.lastHurt;
    if (hurt && hurt.msAgo <= 1500 && hurt.by) {
      const hurtAt = now - hurt.msAgo;
      if (hurtAt > lastBetrayalAt + 1000) {
        const attacker = players.find((p) => p.id === hurt.by);
        if (attacker) {
          lastBetrayalAt = hurtAt;
          acts.push({ peer: peerNameOf(attacker), act: "betrayed" });
        }
      }
    }

    // Keep unused reference clean while allowing future reciprocity extensions.
    void bonds;
    return { peers, atHearth, ...(acts.length ? { acts } : {}) };
  };
}

/** Translates Minecraft state + `BondStore` into `@familiar/region-tpj` inputs each tick. */
export function playerTpj(bonds: BondStore): Pick<TpjRegionOptions, "read"> {
  return {
    read(ws): TpjInput | null {
      const d = minecraftDataOf(ws.state);
      if (!d) return null;
      const now = ws.state.timestamp;
      const players = perceivedPlayersOf(d);
      const peers: RawPeer[] = players.map((p) => {
        const name = peerNameOf(p);
        const bond = bonds.get(name, now);
        return {
          id: p.id,
          name,
          dist: p.dist,
          lookingAt: p.lookingAt ?? null,
          holding: p.heldItem ?? null,
          trust: bond.trust,
          familiarity: bond.familiarity,
        };
      });
      const utterances: SocialUtterance[] = (d.nearby.spoken ?? []).map((u) => ({
        speaker: u.speaker,
        words: u.text.split(/\s+/),
        pointingAt: u.pointingAt,
        at: u.at,
      }));
      return {
        myFocus: d.self.gaze.id ?? ws.attended?.id ?? null,
        peers,
        atHearth: atHearthOf(d),
        utterances,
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
    ...(social.heard.length ? { heard: social.heard.map((u) => `${u.speaker}: ${u.words.join(" ")}`) } : {}),
  };
  return { ...view, data: { ...view.data, social: summary } };
}
