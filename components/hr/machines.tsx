"use client";

import { Fingerprint, Wifi, WifiOff } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useHR } from "./provider";
import { Empty, Metric, PageHeading, Panel, Status } from "./shared";
import {
  formatTime12h,
  machinesOf,
  prettyDate,
  punchesFor,
  today,
  type HRData,
} from "@/lib/hr";

/** A saved sync time, such as "28 Dec 2026, 9:05 AM". */
export function syncLabel(stamp?: string) {
  if (!stamp) return "Never";
  const [day, time] = stamp.split("T");
  return `${prettyDate(day)}, ${formatTime12h(time)}`;
}

/** The original machine punches for one person and day, if there are any. */
export function PunchTimes({
  data,
  employeeId,
  date,
}: {
  data: HRData;
  employeeId: string;
  date: string;
}) {
  const punches = punchesFor(data, employeeId, date);
  if (!punches.length) return null;
  return (
    <span className="muted source-note">
      Punches: {punches.map((p) => formatTime12h(p.time)).join(", ")}
    </span>
  );
}

/** The number of machine punches; opens to show each time. */
export function PunchCount({
  data,
  employeeId,
  date,
}: {
  data: HRData;
  employeeId: string;
  date: string;
}) {
  const punches = punchesFor(data, employeeId, date);
  if (!punches.length) return null;
  return (
    <details className="muted source-note">
      <summary>
        {punches.length} {punches.length === 1 ? "punch" : "punches"}
      </summary>
      {punches.map((p) => formatTime12h(p.time)).join(", ")}
    </details>
  );
}

export function MachinesPage() {
  const { data } = useHR();
  const machines = machinesOf(data);
  const online = machines.filter((m) => m.online).length;
  const punches = (data.machinePunches ?? []).filter((p) => p.date === today());
  return (
    <>
      <PageHeading
        title="Machines"
        description="Punch machines that record attendance."
      />
      <div className="metrics-grid three-metrics">
        <Metric label="Connected" value={online} detail="Sending punches" icon={<Wifi size={18} />} tone="green" />
        <Metric label="Offline" value={machines.length - online} detail="Not sending punches" icon={<WifiOff size={18} />} tone="peach" />
        <Metric label="Punches today" value={punches.length} detail="Received from all machines" icon={<Fingerprint size={18} />} />
      </div>
      <Panel
        title="Punch machines"
        description="Sample machines. Real devices can be added once the backend is ready."
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Machine</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Serial number</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last sync</TableHead>
              <TableHead className="text-right">Punches today</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {machines.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <strong>{m.name}</strong>
                </TableCell>
                <TableCell>{m.location}</TableCell>
                <TableCell>{m.serial}</TableCell>
                <TableCell>
                  <Status value={m.online ? "Connected" : "Offline"} />
                </TableCell>
                <TableCell>{syncLabel(m.lastSync)}</TableCell>
                <TableCell className="text-right">
                  {punches.filter((p) => p.machineId === m.id).length}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!machines.length && <Empty title="No punch machines" />}
      </Panel>
    </>
  );
}
