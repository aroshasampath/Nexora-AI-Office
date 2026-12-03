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
| GET | `/audit-logs` | Owner / Admin | List recent audit logs |

