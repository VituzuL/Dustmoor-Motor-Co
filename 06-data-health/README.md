# Data health

Passing tests prove little if nobody knows what they catch. [`incidents.py`](incidents.py) damages a copy of the warehouse in five ways, runs all the tests and rolls the damage back.

| Incident | Test that notices |
|---|---|
| Ad connector sent a day twice | Ad days have no duplicates |
| Tracking tags were removed | Untracked campaigns under 5% |
| A new channel has no mapping | Every channel is mapped |
| Gold stopped refreshing | Gold leads equal silver leads |
| The CRM deleted leads | Every booking has a lead |
