"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { seedData, type HRData } from "@/lib/hr";

type Store = {
  data: HRData;
  update: (change: (current: HRData) => HRData) => void;
  reset: () => void;
};
const HRContext = createContext<Store | null>(null);
const STORAGE_KEY = "pli-hr-demo-v1";
function migrateBrand(data: HRData): HRData {
  return {
    ...data,
    settings: {
      ...data.settings,
      company:
        data.settings.company === "Bloom Technologies"
          ? "PLI"
          : data.settings.company,
      email:
        data.settings.email === "people@bloom.team"
          ? "hr@pli.example"
          : data.settings.email,
    },
    employees: data.employees.map((e) => ({
      ...e,
      email: e.email.replace("@bloom.team", "@pli.example"),
    })),
    payrolls: data.payrolls.map((p) => ({
      ...p,
      company: p.company === "Bloom Technologies" ? "PLI" : p.company,
    })),
  };
}
export function HRProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<HRData | null>(null);
  useEffect(() => {
    let initial = seedData();
    try {
      const raw =
        localStorage.getItem(STORAGE_KEY) ??
        localStorage.getItem("bloom-hr-demo-v1");
      if (raw) {
        const saved = JSON.parse(raw);
        if (
          saved.version === 1 &&
          ["employees", "attendance", "leaves", "payrolls", "events"].every(
            (key) => Array.isArray(saved[key]),
          ) &&
          saved.settings?.company
        )
          initial = migrateBrand(saved);
        else
          toast.info(
            "The demo data format changed. A fresh workspace has been loaded.",
          );
      }
    } catch {
      toast.warning(
        "Saved demo data could not be read. A fresh workspace has been loaded.",
      );
    }
    setData(initial);
  }, []);
  useEffect(() => {
    if (!data) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      toast.warning(
        "Browser storage is unavailable. Changes will last until this page is closed.",
        { id: "storage-warning" },
      );
    }
  }, [data]);
  if (!data)
    return (
      <div className="loading-workspace">
        <div className="brand-mark">PLI</div>
        <p>Loading HR dashboard…</p>
      </div>
    );
  const update: Store["update"] = (change) =>
    setData((current) => (current ? change(current) : current));
  return (
    <HRContext.Provider
      value={{
        data,
        update,
        reset: () => {
          setData(seedData());
          toast.success("Demo workspace reset.");
        },
      }}
    >
      {children}
    </HRContext.Provider>
  );
}
export function useHR() {
  const store = useContext(HRContext);
  if (!store) throw new Error("useHR must be used inside HRProvider");
  return store;
}
