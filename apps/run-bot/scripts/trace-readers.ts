// Test/experiment helper. Wrap one bot's store before constructing the loop.
// Record workspace access paths, never the observation, prompt or signal values.
import type { WorkspaceStore } from "@familiar/core";

const fields = new Set(["attended", "feeling", "trouble", "needs", "wants", "damped",
  "social", "language", "frontopolar", "surprises", "goal", "current"]);

// Reference behaviour before readers shared the three read-only maps.
export function copyOnRead(store: WorkspaceStore) {
  const view = store.viewFor.bind(store);
  store.viewFor = name => Object.defineProperties(view(name), {
    signals: { get: store.signals }, wants: { get: store.wants }, damped: { get: store.damped },
  });
}

export function traceReaders(store: WorkspaceStore) {
  const view = store.viewFor.bind(store);
  const identities = new WeakSet<object>();
  const counts = { gets: 0, snapshots: 0 };
  const reads = new Map<string, number>();
  const published = new Map<string, number>();
  function add(map: Map<string, number>, key: string) {
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  store.viewFor = reader => {
    const ws = view(reader);
    const publish = ws.setSignal.bind(ws);
    ws.setSignal = (name, value) => {
      add(published, [reader, name].join(","));
      publish(name, value);
    };
    return new Proxy(ws, {
      get(target, key, receiver) {
        if (key === "signals") {
          const signals = target.signals;
          counts.gets++;
          if (!identities.has(signals)) {
            identities.add(signals);
            counts.snapshots++;
          }
          // Attribute the actual key lookup, including earlier publications
          // retained by a reader while another region publishes a new value.
          return new Proxy(signals, {
            get(map, field) {
              if (typeof field === "string") add(reads, [reader, field, map[field]?.source ?? "absent"].join(","));
              return Reflect.get(map, field);
            },
          });
        }
        if (typeof key === "string" && fields.has(key)) add(reads, [reader, "@" + key, "workspace"].join(","));
        return Reflect.get(target, key, receiver);
      },
    });
  };
  return { reads, published, counts };
}
