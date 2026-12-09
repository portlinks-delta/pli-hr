"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import {
  assertValidData,
  downloadText,
  migrateData,
  normalizeNames,
  seedData,
  type HRData,
} from "@/lib/hr";
import { Button } from "@/components/ui/button";
import { Modal } from "./shared";

type Store = {
  data: HRData;
  update: (change: (current: HRData) => HRData) => boolean;
  reset: () => boolean;
  restore: (data: unknown) => boolean;
};
const HRContext = createContext<Store | null>(null);
export const STORAGE_KEY = "pli-hr-demo-v3";

export function HRProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<HRData | null>(null);
  const current = useRef<HRData | null>(null);
  const [recovery, setRecovery] = useState<{
    raw: string;
    error: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  function replace(next: HRData) {
    try {
      const normalized = normalizeNames(next);
      assertValidData(normalized);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      current.current = normalized;
      setData(normalized);
      setRecovery(null);
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error &&
          error.name !== "QuotaExceededError" &&
          error.name !== "SecurityError"
          ? error.message
          : "Could not save changes. Browser storage is full or unavailable.",
      );
      return false;
    }
  }
  useEffect(() => {
    let raw = "";
    try {
      raw =
        localStorage.getItem(STORAGE_KEY) ??
        localStorage.getItem("pli-hr-demo-v2") ??
        localStorage.getItem("pli-hr-demo-v1") ??
        localStorage.getItem("bloom-hr-demo-v1") ??
        "";
      const initial = raw ? migrateData(JSON.parse(raw)) : seedData();
      assertValidData(initial);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      } catch {
        toast.error(
          "Browser storage is unavailable. Changes cannot be saved until storage is enabled.",
        );
      }
      current.current = initial;
      setData(initial);
    } catch (error) {
      setRecovery({
        raw,
        error:
          error instanceof Error
            ? error.message
            : "Saved records could not be read.",
      });
    }
  }, []);
  const update: Store["update"] = (change) => {
    if (!current.current) return false;
    try {
      return replace(change(current.current));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not update this record.",
      );
      return false;
    }
  };
  function restore(value: unknown) {
    try {
      return replace(migrateData(value));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Invalid backup file.",
      );
      return false;
    }
  }
  function reset() {
    const saved = replace(seedData());
    if (saved) toast.success("Sample data restored.");
    return saved;
  }
  if (recovery)
    return (
      <div className="loading-workspace">
        <div className="brand-mark">PLI</div>
        <h1>Saved data could not be loaded</h1>
        <p className="form-error" role="alert">
          {recovery.error}
        </p>
        <p>
          Download your existing data before restoring a backup or resetting the
          demo.
        </p>
        <div className="heading-actions">
          <Button
            variant="outline"
            onClick={() => downloadText("pli-recovery.json", recovery.raw)}
          >
            Download saved data
          </Button>
          <label className="outline-link">
            Restore backup
            <input
              className="sr-only"
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 5e6)
                  return toast.error("Choose a backup smaller than 5 MB.");
                try {
                  restore(JSON.parse(await file.text()));
                } catch {
                  toast.error("This file is not valid JSON.");
                }
                e.target.value = "";
              }}
            />
          </label>
          <Button onClick={() => setConfirmReset(true)}>
            Reset sample data
          </Button>
        </div>
        <Modal
          open={confirmReset}
          onOpenChange={setConfirmReset}
          title="Reset saved data?"
          description="This replaces the saved records with sample data. Download a recovery copy first."
        >
          <div className="form-actions">
            <Button variant="outline" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (reset()) setConfirmReset(false);
              }}
            >
              Reset data
            </Button>
          </div>
        </Modal>
      </div>
    );
  if (!data)
    return (
      <div className="loading-workspace">
        <div className="brand-mark">PLI</div>
        <p>Loading HR dashboard…</p>
      </div>
    );
  return (
    <HRContext.Provider value={{ data, update, restore, reset }}>
      {children}
    </HRContext.Provider>
  );
}
export function useHR() {
  const value = useContext(HRContext);
  if (!value) throw new Error("useHR must be used inside HRProvider");
  return value;
}
