"""Predicts which machine will fail in the next 5 days. Trains on the past, tests on months it never saw.

Run: python 05-predictive-maintenance/model.py   (needs 01-data-platform/build.py first)
"""
import json
from pathlib import Path

import duckdb
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import average_precision_score

HERE = Path(__file__).parent
DB = HERE.parent / "01-data-platform/dustmoor.duckdb"
HORIZON, SPLIT = 5, "2026-07-01"

# One row per machine and working day. Features use that day and the past only.
QUERY = f"""
with day as (
  select machine, cast(ts as date) as date, avg(vibration_mm_s) as vibration, max(vibration_mm_s) as vibration_max,
    avg(temperature_c) as temperature, avg(current_a) as current
  from silver.sensors
  where dayofweek(ts) between 1 and 5 and hour(ts) between 6 and 21
  group by all
), features as (
  select *,
    avg(vibration) over w5 as vibration_5d, avg(temperature) over w5 as temperature_5d, avg(current) over w5 as current_5d,
    vibration - avg(vibration) over w20 as vibration_vs_20d, temperature - avg(temperature) over w20 as temperature_vs_20d
  from day
  window w5 as (partition by machine order by date rows 4 preceding),
         w20 as (partition by machine order by date rows 19 preceding)
)
select f.*, exists (
    select 1 from silver.failures x where x.machine = f.machine
      and cast(x.failed_at as date) > f.date and cast(x.failed_at as date) <= f.date + {HORIZON}) as fails_soon
from features f
where f.date <= (select max(cast(ts as date)) from silver.sensors) - {HORIZON}  -- the outcome must be known
order by date, machine
"""
FEATURES = ["vibration", "vibration_max", "temperature", "current", "vibration_5d", "temperature_5d",
            "current_5d", "vibration_vs_20d", "temperature_vs_20d"]


def score(alerts, y):
    tp = int((alerts & y).sum())
    return {"alerts": int(alerts.sum()), "precision": round(tp / max(int(alerts.sum()), 1), 3),
            "recall": round(tp / max(int(y.sum()), 1), 3)}


def main():
    con = duckdb.connect(str(DB), read_only=True)
    df = con.execute(QUERY).df()
    y = df.fails_soon.to_numpy(bool)
    # Leave HORIZON days between train and test, so no training label looks into the test period.
    split = np.datetime64(SPLIT)
    train = (df.date < split - np.timedelta64(HORIZON, "D")).to_numpy()
    test = (df.date >= split).to_numpy()

    model = RandomForestClassifier(300, min_samples_leaf=8, class_weight="balanced_subsample",
                                   oob_score=True, random_state=7, n_jobs=2)
    model.fit(df.loc[train, FEATURES], y[train])

    # Alert budget: the team can inspect 15% of machine-days. Both cut-offs come from the training period only.
    budget = 0.85
    cut = np.quantile(model.oob_decision_function_[:, 1], budget)
    limit = np.quantile(df.vibration_5d[train], budget)
    prob = model.predict_proba(df.loc[test, FEATURES])[:, 1]
    tested = df[test].assign(prob=prob, alert=prob >= cut)

    failures = con.execute("select * from silver.failures where failed_at >= ? order by failed_at", [SPLIT]).df()
    caught = []
    for f in failures.itertuples():
        day = f.failed_at.normalize()
        window = tested[(tested.machine == f.machine) & (tested.date < day) & (tested.date >= day - np.timedelta64(HORIZON, "D"))]
        caught.append({"machine": f.machine, "failed_at": str(day.date()), "cause": f.cause, "warned": bool(window.alert.any())})

    last = tested.groupby("machine").tail(1)
    result = {
        "split": SPLIT, "horizon_days": HORIZON, "train_rows": int(train.sum()), "test_rows": int(test.sum()),
        "base_rate": round(float(y[test].mean()), 3),
        "average_precision": round(float(average_precision_score(y[test], prob)), 3),
        "model": score(prob >= cut, y[test]),
        "simple_rule": score((df.vibration_5d[test] >= limit).to_numpy(), y[test]),
        "failures": caught,
        "importance": sorted(({"feature": f, "value": round(float(v), 3)} for f, v in zip(FEATURES, model.feature_importances_)),
                             key=lambda r: -r["value"]),
        "cut": round(float(cut), 3),
        "risk": [{"machine": m, "date": str(d.date()), "p": round(float(p), 3)}
                 for m, d, p in zip(tested.machine, tested.date, tested.prob)],
        "now": [{"machine": r.machine, "p": round(float(r.prob), 3)} for r in last.itertuples()],
    }
    (HERE / "results.json").write_text(json.dumps(result), encoding="utf-8")
    return result


if __name__ == "__main__":
    r = main()
    print(json.dumps({k: v for k, v in r.items() if k not in ("risk", "failures")}, indent=1))
    print("failures warned:", sum(f["warned"] for f in r["failures"]), "of", len(r["failures"]))
