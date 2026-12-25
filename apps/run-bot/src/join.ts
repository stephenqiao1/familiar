import { baseFileFor, connect, homeOf, setupBase, type Base } from "@familiar/minecraft";
import type { ServerArgs } from "./args.js";

export { homeOf };

/** The login name stays public. Only the storage key depends on the track. */
export function historyKey(name: string, emergent = false): string {
  if (!name || /[/\\]/.test(name) || name === "." || name === "..") throw new Error("Invalid history name");
  return emergent ? `.emergent/${name}` : name;
}

type Bot = Awaited<ReturnType<typeof connect>>;

/** Joins the server and finds (or builds) the base. Logs out again if the base can't be set up. */
export async function joinWithBase({ host, port, name }: ServerArgs, store = name): Promise<{ bot: Bot; base: Base }> {
  const bot = await connect({ host, port, username: name });
  const base = await setupBase(bot, baseFileFor(store)).catch((error: unknown) => {
    bot.quit();
    throw error;
  });
  console.log(`Joined ${host}:${port} as ${name}.`);
  console.log(`Base (${baseFileFor(store)}): camp=${base.camp ?? "none"}, chest=${base.chest ?? "none"}, bed=${base.bed ?? "none"}`);
  return { bot, base };
}
