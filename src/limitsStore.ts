import { invoke } from "@tauri-apps/api/core";
import { useEffect, useSyncExternalStore } from "react";
import { type Limits, rows } from "./codexUsage";

type Snapshot = {
  data?: Limits;
  checked?: number;
  error?: string;
  loading: boolean;
};
let snapshot: Snapshot = { loading: false };
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const current = () => snapshot;
function update(value: Snapshot) {
  snapshot = value;
  for (const listener of listeners) listener();
}

// Settings and Advisor share an in-memory snapshot. Ignore any outstanding
// reads for the old CLI or account after connection changes.
let generation = 0;
export async function refreshLimits() {
  if (snapshot.loading) return;
  const id = ++generation;
  update({ ...snapshot, loading: true, error: undefined });
  try {
    const data = await invoke<Limits>("codex_limits");
    if (id !== generation) return;
    if (!Array.isArray(data?.buckets)) throw new Error();
    update({ data, checked: Date.now(), loading: false });
  } catch (error) {
    if (id !== generation) return;
    update({
      loading: false,
      error:
        typeof error === "string"
          ? error
          : "Codex 사용 한도를 가져오지 못했습니다.",
    });
  }
}
export function invalidateLimits() {
  generation++;
  update({ loading: false });
  if (listeners.size) void refreshLimits();
}

export function checkIfDue() {
  if (document.hidden) return;
  const now = Date.now();
  const checked = snapshot.checked ?? 0;
  const expired =
    snapshot.data &&
    rows(snapshot.data).some(
      (r) => r.reset && r.reset > checked && r.reset <= now,
    );
  if (expired || now - checked >= 60_000) void refreshLimits();
}
export function useLimits() {
  const value = useSyncExternalStore(subscribe, current);
  useEffect(() => {
    checkIfDue();
    window.addEventListener("focus", checkIfDue);
    document.addEventListener("visibilitychange", checkIfDue);
    return () => {
      window.removeEventListener("focus", checkIfDue);
      document.removeEventListener("visibilitychange", checkIfDue);
    };
  }, []);
  useEffect(() => {
    if (!value.checked || !value.data || value.loading) return;
    const { checked } = value;
    const resets = rows(value.data).flatMap((r) =>
      r.reset && r.reset > checked ? [r.reset] : [],
    );
    const next = Math.min(checked + 300_000, ...resets);
    const timer = window.setTimeout(
      checkIfDue,
      Math.max(0, next - Date.now() + 1000),
    );
    return () => window.clearTimeout(timer);
  }, [value]);
  return value;
}
