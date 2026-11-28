import "server-only";

import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import { restSelectSnapshot } from "@/lib/supabase/rest";
import { decryptWorkshopStateFromStorage } from "@/lib/workshop/state-crypto";
import { normalizeWorkshopState } from "@/lib/workshop/normalize-state";
import type { WorkshopState } from "@/lib/workshop/types";

const TABLE = "workshop_app_snapshots";
const ROW_ID = "singleton";

type SnapshotRow = {
  state: WorkshopState | null;
  updated_at: string | null;
};

function validState(value: unknown): value is WorkshopState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<WorkshopState>;
  return Boolean(
    state.company?.id &&
      state.updatedAt &&
      Array.isArray(state.users) &&
      Array.isArray(state.customers) &&
      Array.isArray(state.vehicles) &&
      Array.isArray(state.orders) &&
      Array.isArray(state.documents),
  );
}

/** Carrega snapshot da oficina (somente servidor). */
export async function loadWorkshopStateServer(): Promise<WorkshopState | null> {
  if (!isSupabaseServerConfigured()) return null;

  const rest = await restSelectSnapshot<SnapshotRow>(TABLE, ROW_ID, "state,updated_at");
  if (rest.error || !rest.data?.state) return null;

  try {
    const decrypted = decryptWorkshopStateFromStorage(rest.data.state);
    if (!validState(decrypted)) return null;
    return normalizeWorkshopState(decrypted);
  } catch {
    return null;
  }
}