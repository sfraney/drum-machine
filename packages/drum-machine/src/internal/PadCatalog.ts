import type { PadDefinition } from "../index.js";

/** Validate and freeze consumer-provided pad definitions without changing their literal ID types. */
export function definePadCatalog<const Pads extends readonly PadDefinition[]>(pads: Pads): Pads {
  const ids = new Set<string>();
  const copy = pads.map((pad) => {
    if (pad.id.length === 0 || ids.has(pad.id)) {
      throw new Error(`Pad IDs must be non-empty and unique: ${pad.id}`);
    }
    if (pad.label.trim().length === 0) {
      throw new Error(`Pad ${pad.id} must have a non-empty label.`);
    }
    if (pad.sample.url.trim().length === 0) {
      throw new Error(`Pad ${pad.id} must have a sample URL.`);
    }
    ids.add(pad.id);
    return Object.freeze({ ...pad, sample: Object.freeze({ ...pad.sample }) });
  });
  return Object.freeze(copy) as unknown as Pads;
}
