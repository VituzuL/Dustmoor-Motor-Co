"""Where should the next dealer open? Runs the plan in protocol.md, with no choices left to make here.
Run: python 09-market-study/study.py"""
import json
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).parent
DISCOVERY = [1996, 1999, 2002, 2005]  # windows that shaped the rules (they end by 2008)
TEST = [2012, 2015, 2018]  # windows the rules never saw. They stop in 2021: 2022 and 2023 are federal estimates
HORIZON, JUMP, TOP = 3, 0.30, 10
RULES = {
    "Empty markets grow more": lambda bikes, share, t: -share.loc[t - 1],
    "Growth continues": lambda bikes, share, t: np.log(bikes.loc[t - 1] / bikes.loc[t - 1 - HORIZON]),
}


def load():
    raw = json.loads((HERE / "data/registrations.json").read_text(encoding="utf-8"))
    rows = pd.DataFrame(raw["rows"], columns=raw["columns"])
    rows["vehicles"] = rows[["auto", "bus", "truck"]].sum(axis=1)
    bikes = rows.pivot(index="year", columns="state", values="motorcycle").astype(float)
    return bikes, 1000 * bikes / rows.pivot(index="year", columns="state", values="vehicles")


def window(bikes, share, rule, t, clean=True):
    """One window: what the rule said with data up to year t-1, and what happened from t to t+3."""
    # The signal stops one year before the growth starts. Without the gap, one bad count in year t would lower
    # the signal and raise the growth at the same time, and the rule would look right by mistake.
    frame = pd.DataFrame({"signal": RULES[rule](bikes, share, t), "growth": bikes.loc[t + HORIZON] / bikes.loc[t] - 1})
    if clean:
        steps = np.log(bikes.loc[t - 1 - HORIZON:t + HORIZON]).diff().iloc[1:].abs()
        frame = frame[steps.max() <= JUMP]
    return frame.dropna()


def rank_corr(frame):
    return frame.signal.rank().corr(frame.growth.rank())


def evaluate(bikes, share, rule, years, clean=True, draws=5000):
    frames = [window(bikes, share, rule, t, clean) for t in years]
    observed = [rank_corr(f) for f in frames]
    rng, rank = np.random.default_rng(7), [(f.signal.rank().to_numpy(), f.growth.rank().to_numpy()) for f in frames]
    # Chance level: shuffle the growth between states inside each window.
    chance = np.array([np.mean([np.corrcoef(s, rng.permutation(g))[0, 1] for s, g in rank]) for _ in range(draws)])
    picks = [f.growth[f.signal.nlargest(TOP).index].median() - f.growth.median() for f in frames]
    return {"windows": [{"from": t, "to": t + HORIZON, "states": len(f), "rank_corr": round(float(c), 3), "top10_edge": round(float(p), 4)}
                        for t, f, c, p in zip(years, frames, observed, picks)],
            "mean_rank_corr": round(float(np.mean(observed)), 3),
            "p_value": round(float((1 + (chance >= np.mean(observed)).sum()) / (1 + draws)), 4),
            "top10_edge": round(float(np.mean(picks)), 4)}


def verdict(result):
    """The falsifier of protocol.md, section 6. Two hypotheses were tested, so the limit is 0.05 / 2."""
    same_sign = all(w["rank_corr"] > 0 for w in result["windows"])
    return "not rejected" if result["mean_rank_corr"] >= 0.20 and same_sign and result["p_value"] <= 0.025 else "rejected"


if __name__ == "__main__":
    import sys
    bikes, share = load()
    if "--discovery" in sys.argv:
        for rule in RULES:
            print(rule, json.dumps(evaluate(bikes, share, rule, DISCOVERY)))
        sys.exit()
    out = {"rules": {}}
    for rule in RULES:
        test = evaluate(bikes, share, rule, TEST)
        out["rules"][rule] = {"discovery": evaluate(bikes, share, rule, DISCOVERY), "test": test, "verdict": verdict(test),
                              "test_with_every_state": evaluate(bikes, share, rule, TEST, clean=False)}
    out["national"] = [[int(y), int(v)] for y, v in bikes.loc[:2021].sum(axis=1).items()]
    out["share_2021"] = [[s, round(float(v), 1), int(bikes.loc[2021, s])] for s, v in share.loc[2021].sort_values().items()]
    out["points"] = [[s, t, round(float(-r.signal), 2), round(float(r.growth), 4)] for t in TEST
                     for s, r in window(bikes, share, "Empty markets grow more", t).iterrows()]
    (HERE / "results.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
    for rule, r in out["rules"].items():
        print(rule, "->", r["verdict"], json.dumps(r["test"]))
