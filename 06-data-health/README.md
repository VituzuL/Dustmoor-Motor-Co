# Data health

Passing tests prove little if nobody knows what they catch. [`incidents.py`](incidents.py) damages a copy of the warehouse in five ways, runs all the tests and rolls the damage back.

| Incident | Test that notices |
|---|---|
| Ad connector sent a day twice | Ad days have no duplicates |
| Tracking tags were removed | Untracked campaigns under 5% |
| A new channel has no mapping | Every channel is mapped |
| Gold stopped refreshing | Gold leads equal silver leads |
| The CRM deleted leads | Every booking has a lead |

[`health.html`](../docs/health.html) shows each incident as a motorcycle problem. The engine is the warehouse, the clutch is the tests and the wheel is the dashboards. When a critical test fails, the clutch opens: new data still arrives, the dashboards keep the last good day, and the assistant tells the owner what to do. A warning sends the message and keeps the clutch closed. The test results come from `incidents.py`; the scene and the message are a simulation. The alert workflow is in [`data-health-alert.json`](../04-automations/data-health-alert.json).
