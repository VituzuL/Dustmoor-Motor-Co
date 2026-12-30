# Predictive maintenance

**Question:** which machine will fail in the next 5 days?

- **Data:** hourly vibration, temperature and current from 6 simulated machines, over 18 months.
- **Model:** random forest, with one row per machine and working day.
- **Fair test:** it trains on data before July 2026 and is tested on the months after. A 5-day gap keeps the answers of the test out of the training.
- **Comparison:** a simple vibration limit. A model that does not beat it is not worth running.

| Method | Useful alerts | Failure days caught |
|---|---|---|
| Random forest | 41.3% | 89.3% |
| Simple vibration limit | 41.5% | 78.6% |

The model warned before 16 of 20 failures. It catches more failure days than the simple limit, with the same share of useful alerts. More than half of its alerts were false alarms.

**Limits:** the simulator makes most failures come from wear, so the signal exists by design. Some failures are sudden, and no sensor announces them. These results show the method, not what a real factory would get.
