import type { GroundedLexicon } from "./lexicon.js";

// A vocal motor constraint. The sound has no connection to a world, place or identity.
const consonants = "bdgklmnprstv";
const vowels = "aeiou";
const form = new RegExp(`^(?:[${consonants}][${vowels}]){3}$`);
export const CONTACT = "social:contact";

// Public greetings use the same trust floor as conversational replies.
export const REPLY_TRUST = 0.25;

export function canAddress(peer: { trust: number; dist: number }): boolean {
  return peer.trust >= REPLY_TRUST && peer.dist <= 24;
}

export function address(name: string): string {
  const letters = name.toLowerCase().replace(/[^a-z]/g, "");
  return letters.length >= 2 && letters.length <= 12 ? letters : "friend";
}

export function contactForm(word: string): boolean {
  return form.test(word);
}

/** One private innovation per speaker. An observed variant can displace it
 * immediately. Repeated independent turns strengthen the existing lexicon. */
export function createContactVoice(random = Math.random) {
  const sample = (letters: string) => letters[Math.floor(random() * letters.length)]!;
  const encounters = new Map<string, { seen: number; ready: number }>();
  let invention: string | undefined;
  return {
    observe(names: readonly string[], now: number) {
      for (const [name, e] of encounters) if (now - e.seen > 60_000) encounters.delete(name);
      for (const name of names) {
        const e = encounters.get(name);
        if (e) e.seen = now;
        else encounters.set(name, { seen: now, ready: now + 1_000 + random() * 5_000 });
      }
    },
    ready(name: string, now: number) {
      return (encounters.get(name)?.ready ?? Infinity) <= now;
    },
    greeted(name: string) {
      const e = encounters.get(name);
      if (e) e.ready = Infinity;
    },
    word(lexicon: GroundedLexicon, adopt: boolean) {
      if (adopt) {
        const word = lexicon.wordFor(CONTACT, 1);
        if (contactForm(word)) return word;
      }
      return invention ??= Array.from({ length: 3 }, () => sample(consonants) + sample(vowels)).join("");
    },
  };
}
