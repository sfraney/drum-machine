import type { ProjectDocument } from "./Project";

export interface ProjectStorage {
  loadCurrent(): Promise<unknown | null>;
  saveCurrent(project: ProjectDocument): Promise<void>;
}

export class MemoryProjectStorage implements ProjectStorage {
  constructor(private project: unknown | null = null) {}

  async loadCurrent(): Promise<unknown | null> {
    return this.project;
  }

  async saveCurrent(project: ProjectDocument): Promise<void> {
    this.project = structuredClone(project);
  }
}

const databaseName = "pad-room-projects";
const storeName = "projects";
const currentProjectKey = "current";

export class IndexedDbProjectStorage implements ProjectStorage {
  private databasePromise: Promise<IDBDatabase> | null = null;

  constructor(private readonly factory?: IDBFactory) {}

  async loadCurrent(): Promise<unknown | null> {
    const database = await this.openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, "readonly");
      const request = transaction.objectStore(storeName).get(currentProjectKey);
      request.onsuccess = () => resolve(request.result?.project ?? null);
      request.onerror = () => reject(request.error ?? new Error("Could not read the saved project."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Could not read the saved project."));
    });
  }

  async saveCurrent(project: ProjectDocument): Promise<void> {
    const database = await this.openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite");
      transaction.objectStore(storeName).put({ key: currentProjectKey, project });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not save the project."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Could not save the project."));
    });
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.databasePromise) return this.databasePromise;
    const factory = this.factory ?? globalThis.indexedDB;
    if (!factory) return Promise.reject(new Error("This browser does not support local project storage."));
    const opening: Promise<IDBDatabase> = new Promise((resolve, reject) => {
      const request = factory.open(databaseName, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(storeName)) {
          request.result.createObjectStore(storeName, { keyPath: "key" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Could not open project storage."));
      request.onblocked = () => reject(new Error("Project storage is busy in another app tab."));
    });
    this.databasePromise = opening.catch((error: unknown) => {
      this.databasePromise = null;
      throw error;
    });
    return this.databasePromise;
  }
}

