export type AgentStatus =
  | "working" | "in_meeting" | "on_break" | "idle"
  | "off_duty" | "waiting_for_approval" | "paused" | "error";

export interface Shift {
  /** 0=Sunday..6=Saturday */
  days: number[];
  /** "HH:MM" 24h, local to timezone */
  start: string;
  end: string;
}
export interface Break { start: string; end: string; /** may authorize background monitoring */ allowMonitoring?: boolean }
export interface ScheduleInput {
  timezone: string;
  shifts: Shift[];
  breaks: Break[];
  /** ISO dates "YYYY-MM-DD" */
  holidays: string[];
}
export interface OperationalState {
  /** Hard overrides take precedence over any schedule */
  globalStop?: boolean;
  paused?: boolean;
  inMeeting?: boolean;
  waitingApproval?: boolean;
  error?: boolean;
}
export type Decision = {
  status: AgentStatus;
  /** may ordinary task execution run? */
  canExecuteTasks: boolean;
  /** may authorized background monitoring run? */
  canMonitor: boolean;
};

const toMin = (hhmm: string): number => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) throw new Error(`Invalid time: ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
};
const inRange = (t: number, s: string, e: string): boolean => {
  const a = toMin(s), b = toMin(e);
  return a <= b ? t >= a && t < b : t >= a || t < b; // supports overnight
};

export function localParts(at: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short",
  });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  const dayIdx = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday as string);
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
    day: dayIdx,
  };
}

/** Pure evaluator: decides an agent's state from schedule + overrides at a time. */
export function evaluateSchedule(s: ScheduleInput, at: Date, o: OperationalState = {}): Decision {
  const stop = (status: AgentStatus): Decision => ({ status, canExecuteTasks: false, canMonitor: false });
  if (o.globalStop || o.paused) return stop("paused");
  if (o.error) return stop("error");

  const { date, minutes, day } = localParts(at, s.timezone);
  if (s.holidays.includes(date)) return stop("off_duty");

  const onShift = s.shifts.some((sh) => sh.days.includes(day) && inRange(minutes, sh.start, sh.end));
  if (!onShift) return stop("off_duty");

  const br = s.breaks.find((b) => inRange(minutes, b.start, b.end));
  if (br) return { status: "on_break", canExecuteTasks: false, canMonitor: br.allowMonitoring === true };

  if (o.inMeeting) return { status: "in_meeting", canExecuteTasks: false, canMonitor: true };
  if (o.waitingApproval) return { status: "waiting_for_approval", canExecuteTasks: false, canMonitor: true };
  return { status: "working", canExecuteTasks: true, canMonitor: true };
}

