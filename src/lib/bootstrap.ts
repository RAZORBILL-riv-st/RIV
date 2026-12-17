import { ensureSchemaReady } from "../../db/seed";
import { getPool } from "./db";

declare global {
  // eslint-disable-next-line no-var
  var __razorbillDbReadyPromise: Promise<void> | undefined;
}

export async function ensureDatabaseReady(): Promise<void> {
  if (!globalThis.__razorbillDbReadyPromise) {
    globalThis.__razorbillDbReadyPromise = (async () => {
      try {
        await ensureSchemaReady(getPool());
      } catch (err) {
        globalThis.__razorbillDbReadyPromise = undefined;
        throw err;
      }
    })();
  }
  return globalThis.__razorbillDbReadyPromise;
}
