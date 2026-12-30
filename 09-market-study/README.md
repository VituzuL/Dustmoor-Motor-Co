# Where should the next dealer open?

A study with real public data: the motorcycles that each U.S. state registered from 1990 to 2021.

**Result:** do not choose a state because its numbers are growing. Two popular ideas went to the test, and both were rejected.

| Idea | Mean rank correlation in the test | Chance of such a result by luck |
|---|---|---|
| Empty markets grow more | -0.07 | 0.80 |
| States that grew keep growing | 0.06 | 0.25 |

The protocol asked for 0.20 or more, above zero in every window.

**How it works**
- [`protocol.md`](protocol.md) came first, with the result that would reject each idea. The commit history shows the order.
- Data up to 2010 shaped the rules. Three later windows, from 2012 to 2021, tested them once.
- [`fetch.py`](fetch.py) gets the data, and [`study.py`](study.py) runs the test.

**Limits:** a registration is not a sale, the study does not show causes, and three windows are few.

Data: Federal Highway Administration, Highway Statistics, table MV-1, through [data.transportation.gov](https://data.transportation.gov).
