import { describe, expect, it } from "vitest";
import { createProjectDocument } from "../../src/internal/Project";
import { IndexedDbProjectStorage } from "../../src/internal/ProjectStorage";
import { defaultTransportConfig } from "../../src/internal/Transport";
import type { ProjectDocument } from "../../src/index";

function fakeIndexedDbFactory(): IDBFactory {
  const records = new Map<string, { key: string; project: unknown }>();
  let hasStore = false;
  const database = {
    objectStoreNames: { contains: () => hasStore },
    createObjectStore: () => { hasStore = true; return {}; },
    transaction: () => {
      const transaction: Record<string, unknown> = { oncomplete: null, onerror: null, onabort: null };
      transaction.objectStore = () => ({
        get: (key: string) => {
          const request: Record<string, unknown> = { result: undefined, error: null, onsuccess: null, onerror: null };
          queueMicrotask(() => {
            request.result = records.get(key);
            (request.onsuccess as ((event: Event) => void) | null)?.(new Event("success"));
          });
          return request;
        },
        put: (record: { key: string; project: unknown }) => {
          records.set(record.key, record);
          queueMicrotask(() => (transaction.oncomplete as ((event: Event) => void) | null)?.(new Event("complete")));
        },
      });
      return transaction;
    },
  };
  return {
    open: () => {
      const request: Record<string, unknown> = { result: database, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        if (!hasStore) (request.onupgradeneeded as ((event: IDBVersionChangeEvent) => void) | null)?.(new Event("upgrade") as IDBVersionChangeEvent);
        (request.onsuccess as ((event: Event) => void) | null)?.(new Event("success"));
      });
      return request;
    },
  } as unknown as IDBFactory;
}

describe("IndexedDbProjectStorage", () => {
  it("creates its store and saves and loads the current project", async () => {
    const storage = new IndexedDbProjectStorage(fakeIndexedDbFactory());
  const project = createProjectDocument(defaultTransportConfig, 4, []);

    await storage.saveCurrent(project);
    await expect(storage.loadCurrent()).resolves.toEqual(project);
  });
});
