"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { UserRound } from "lucide-react";
import { useHR } from "./provider";
import { Field, FilterSelect } from "./shared";
import type { Employee, HRData } from "@/lib/hr";

// The employee chosen last, shared by My Space and Approvals so the choice stays
// when moving between them. Next keeps visited pages mounted, hence a store.
let lastEmployee = "";
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function remember(id: string) {
  lastEmployee = id;
  listeners.forEach((listener) => listener());
}

/** The employee being previewed: ?employee=ID, else the last chosen, else the first active one. */
export function usePreviewEmployee(data: HRData): Employee | undefined {
  const requested = useSearchParams().get("employee") ?? "";
  const remembered = useSyncExternalStore(subscribe, () => lastEmployee, () => "");
  useEffect(() => {
    if (!requested || requested === lastEmployee) return;
    remember(requested);
  }, [requested]);
  const active = data.employees.filter((e) => e.status === "Active");
  return (
    active.find((e) => e.id === (requested || remembered)) ??
    active[0] ??
    data.employees[0]
  );
}

/** The active employee acting on approvals. There is no login yet. */
export function useActor(): Employee | undefined {
  const { data } = useHR();
  const remembered = useSyncExternalStore(subscribe, () => lastEmployee, () => "");
  const active = data.employees.filter((e) => e.status === "Active");
  return active.find((e) => e.id === remembered) ?? active[0];
}
function useActorSelect(label: string) {
  const { data } = useHR();
  const actor = useActor();
  return (
    <FilterSelect
      label={label}
      value={actor?.id ?? ""}
      onChange={remember}
      options={data.employees
        .filter((e) => e.status === "Active")
        .map((e) => ({ value: e.id, label: `${e.name} (${e.code ?? e.id})` }))}
    />
  );
}
export function ActorPicker() {
  return (
    <div className="preview-as">
      <UserRound size={16} />
      <span>Preview as</span>
      {useActorSelect("Preview as employee")}
      <small className="muted">Demo view. Employee login comes with the backend.</small>
    </div>
  );
}
/** Who is asking, for forms that send something for approval. */
export function RequestedBy() {
  return <Field label="Requested by">{useActorSelect("Requested by")}</Field>;
}
