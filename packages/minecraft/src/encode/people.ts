// Who another player is to this bot. The state says it in the player's own `type`, so that every
// reader of a thing's kind (the views, the conditions, what is wanted, what is unexpected) reads
// who they are and not the bare word "player". Add a relation: add its word here; whoever tells
// the encoder who is who (`EncodeContext.relationOf`) then uses it.

/** What a known person is to the bot: one of its own camp, one it does not know, or one it has learned to distrust. */
export const RELATIONS = ["campmate", "stranger", "rival"] as const;
export type Relation = (typeof RELATIONS)[number];

/** A person nobody has said anything about (no social sense, or a state made without one). */
export const UNKNOWN_PERSON = "player";

const PERSON_KINDS: ReadonlySet<string> = new Set([UNKNOWN_PERSON, ...RELATIONS]);

/** True when a thing's kind is a person's (another player, whatever they are to the bot). */
export const isPerson = (type: string): boolean => PERSON_KINDS.has(type);
