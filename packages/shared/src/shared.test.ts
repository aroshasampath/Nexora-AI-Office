import { describe, it, expect } from "vitest";
import { evaluateSchedule, authorizeToolCall, type ScheduleInput } from "./index";

const sched: ScheduleInput = {
  timezone: "UTC",
  shifts: [{ days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00" }],
  breaks: [
    { start: "13:00", end: "14:00" },
    { start: "11:00", end: "11:15", allowMonitoring: true },
  ],
  holidays: ["2026-12-25"],
};
const at = (s: string) => new Date(s);

describe("schedule", () => {
  it("works during shift", () => {
    const d = evaluateSchedule(sched, at("2026-12-02T10:00:00Z"));
    expect(d).toMatchObject({ status: "working", canExecuteTasks: true });
  });
  it("enters and leaves lunch break", () => {
    expect(evaluateSchedule(sched, at("2026-12-02T13:30:00Z")))
      .toMatchObject({ status: "on_break", canExecuteTasks: false, canMonitor: false });
    expect(evaluateSchedule(sched, at("2026-12-02T14:00:00Z")).status).toBe("working");
  });
  it("only authorized monitoring continues on break", () => {
    expect(evaluateSchedule(sched, at("2026-12-02T11:05:00Z")).canMonitor).toBe(true);
  });
  it("off duty at night, weekend and holiday", () => {
    expect(evaluateSchedule(sched, at("2026-12-02T20:00:00Z")).status).toBe("off_duty");
    expect(evaluateSchedule(sched, at("2026-12-05T10:00:00Z")).status).toBe("off_duty");
    expect(evaluateSchedule({ ...sched, holidays: ["2026-12-02"] }, at("2026-12-02T10:00:00Z")).status).toBe("off_duty");
  });
  it("global stop and pause override everything", () => {
    expect(evaluateSchedule(sched, at("2026-12-02T10:00:00Z"), { globalStop: true }).canExecuteTasks).toBe(false);
    expect(evaluateSchedule(sched, at("2026-12-02T10:00:00Z"), { paused: true }).status).toBe("paused");
  });
  it("supports overnight shifts", () => {
    const n: ScheduleInput = { ...sched, shifts: [{ days: [3], start: "22:00", end: "06:00" }], breaks: [] };
    expect(evaluateSchedule(n, at("2026-12-02T23:00:00Z")).status).toBe("working");
  });
});

describe("permissions", () => {
  const agent = { id: "a1", type: "agent" as const, orgId: "o" };
  const owner = { id: "u1", type: "human" as const, role: "owner" as const, orgId: "o" };
  it("denies tools without grant", () => {
    expect(authorizeToolCall(agent, "task.create", [], { globalStop: false })).toMatchObject({ allowed: false });
  });
  it("agent cannot grant itself permissions", () => {
    expect(authorizeToolCall(agent, "permission.grant", [{ tool: "permission.grant", grantedBy: "u1" }], { globalStop: false }))
      .toMatchObject({ allowed: false, reason: "owner_only" });
  });
  it("rejects self-issued grants", () => {
    expect(authorizeToolCall(agent, "task.create", [{ tool: "task.create", grantedBy: "a1" }], { globalStop: false }))
      .toMatchObject({ allowed: false, reason: "self_granted" });
  });
  it("external outreach needs approval", () => {
    expect(authorizeToolCall(agent, "email.send_external", [{ tool: "email.send_external", grantedBy: "u1" }], { globalStop: false }))
      .toEqual({ allowed: true, needsApproval: true });
  });
  it("global stop blocks owner too", () => {
    expect(authorizeToolCall(owner, "task.create", [], { globalStop: true })).toMatchObject({ allowed: false });
  });
});

