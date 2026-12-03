# API Reference — Nexora AI Office (Phase 1)

All endpoints except `GET /health` require `Authorization: Bearer <supabase_jwt>`.

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/health` | Public | Health check (`{ ok: true }`) |
| POST | `/office/bootstrap` | Authenticated (no org) | Create organization, assign `owner`, seed 10 departments & 8 cyber units |
| GET | `/office` | Member+ | Get organization details & operational flags |
| PATCH | `/office/flags` | Owner | Update `global_stop` and `autonomy_paused` |
| GET | `/departments` | Member+ | List departments |
| POST | `/departments` | Owner / Admin | Create department |
| PATCH | `/departments/:id` | Owner / Admin | Update or pause/resume department |
| GET | `/business-units` | Member+ | List business units (optional `?department_id=`) |
| POST | `/business-units` | Owner / Admin | Create business unit |
| PATCH | `/business-units/:id` | Owner / Admin | Update business unit |
| GET | `/employees` | Member+ | List AI employees |
| POST | `/employees` | Owner / Admin | Create draft AI employee |
| PATCH | `/employees/:id` | Owner / Admin | Update or pause/disable employee |
| POST | `/employees/:id/activate` | Owner / Admin | Validate configuration and activate employee |
| GET / POST | `/employees/:id/schedules` | Member+ / Admin+ | List or add work shift |
| GET / POST | `/employees/:id/breaks` | Member+ / Admin+ | List or add break window |
| POST | `/employees/:id/run` | Manager+ | Execute a bounded Gemini agent turn |
| GET / POST | `/projects` | Member+ / Manager+ | List or create projects |
| GET / POST / PATCH | `/tasks` & `/tasks/:id` | Member+ / Manager+ | List, create, or update tasks |
| POST | `/tasks/:id/delegate` | Manager+ | Delegate a subtask (enforces max delegation depth) |
| GET / POST | `/conversations` | Member+ | List or create persistent conversations |
| GET / POST | `/conversations/:id/messages` | Member+ | List or send messages (enforces max messages & dedupe) |
| GET / POST | `/memory` | Member+ | Search or store 4-layer memory |
| GET | `/ai-usage` | Member+ | View Gemini token usage records |
| GET / POST | `/workflows` & `/workflow-runs` | Member+ / Manager+ | List or create workflows and runs |
| POST | `/workflow-runs/:id/advance` | Manager+ | Advance workflow run (pauses on approval) |
| GET / POST | `/approvals` | Member+ | List or request Owner approval |
| POST | `/approvals/:id/decide` | Owner | Approve or reject (resumes/cancels linked workflow) |
| GET / POST | `/meetings` | Member+ / Manager+ | List or schedule meetings |
| POST | `/meetings/:id/start` & `complete` | Manager+ | Start or complete meeting with summary & tasks |
| GET / POST | `/employee-templates` & `/employees/propose` | Admin+ / Manager+ | Approved templates & dynamic draft proposal |
| GET / POST | `/scheduled-operations` & `/cron/tick` | Member+ / Admin+ | Recurring ops & manual schedule tick |
| GET / POST | `/notifications` & `/notifications/:id/read` | Member+ | View or mark notifications read |
| GET | `/activity-logs` | Member+ | View real activity feed |
| GET / POST | `/opportunities` | Member+ / Manager+ | List or record business opportunities |
| POST | `/opportunities/:id/submit` | Manager+ | Submit validated opportunity for Owner investment approval |
| GET / POST | `/business-plans` | Member+ / Manager+ | List or create business plans |
| GET / POST / PATCH | `/ventures` & `/ventures/:id` | Member+ / Manager+ | List, create (approval-gated), or update ventures |
| GET / POST | `/services` & `/clients` | Member+ / Manager+ | Service catalog and client directory |
| GET / POST | `/leads` | Member+ / Manager+ | List or add leads (duplicate-checked) |
| POST | `/leads/:id/request-outreach` & `send-outreach` | Manager+ | Request Owner approval & send approved outreach |
| POST | `/leads/:id/convert` | Manager+ | Convert lead to client |
| GET / POST | `/proposals` & `/contracts` | Member+ / Manager+ | Manage client proposals and contracts |
| GET / POST | `/security-assessments` | Member+ / Manager+ | Schedule authorized security/VAPT assessments |
| POST | `/security-assessments/:id/begin` | Manager+ | Begin VAPT (enforces auth, allowlist, window & approval) |
| GET / POST | `/findings` & `/findings/:id/qa-review` | Member+ / Manager+ | Record findings and independent QA review |
| GET / POST | `/budgets` | Member+ / Admin+ | List or set department/venture/project budgets |
| GET / POST | `/invoices` & `/invoices/:id/mark-paid` | Member+ / Admin+ | Create invoices and mark paid |
| GET / POST | `/expenses` & `/expenses/:id/pay` | Manager+ / Admin+ | Submit expenses & pay (requires Owner approval) |
| GET / POST | `/campaigns` | Member+ / Manager+ | Marketing campaigns (approval-gated when budgeted) |
| GET | `/reports/summary` | Member+ | Real financial & operational profitability summary |
| PATCH | `/office/settings` | Owner | Update organization name and timezone |
| GET | `/audit-logs` | Owner / Admin | List recent audit logs |

