# Agent Design — Nexora AI Office

## Employee States
`working`, `in_meeting`, `on_break`, `idle`, `off_duty`, `waiting_for_approval`, `paused`, `error`.

## Schedule & Break Evaluation (`packages/shared/src/schedule.ts`)
`evaluateSchedule(schedule, at, operationalState)` is a pure function:
1. `globalStop` or `paused` -> `paused` (`canExecuteTasks: false`, `canMonitor: false`).
2. `error` -> `error`.
3. Holiday or outside shift -> `off_duty`.
4. Inside break -> `on_break` (`canExecuteTasks: false`, `canMonitor` only if `allowMonitoring === true`).
5. `inMeeting` / `waitingApproval` -> respective state (`canExecuteTasks: false`).
6. Otherwise -> `working` (`canExecuteTasks: true`).

## Planned (Phase 2+)
- Gemini runtime via `@google/genai` with function calling, structured outputs, token budgets, and 4-layer memory.

