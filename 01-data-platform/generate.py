"""Simulates Dustmoor, a fictional company that builds and sells custom motorcycles.

Every number comes from the random generator below. Nothing is copied from a real company.
The raw data is dirty on purpose (duplicates, mixed casing, missing campaigns), because
cleaning it is the job of the silver layer.
"""
import numpy as np
import pandas as pd

SEED = 7
START, END = "2025-07-01", "2026-12-31"

# channel: (leads per day, cost per lead, lead->booking, booking->attended, attended->win)
CHANNELS = {
    "Paid Social":    (22, 190, 0.24, 0.56, 0.17),
    "Paid Search":    (14, 330, 0.36, 0.67, 0.26),
    "Email":          (8, 0, 0.33, 0.70, 0.25),
    "Organic Search": (10, 0, 0.31, 0.71, 0.28),
    "Referral":       (4, 0, 0.48, 0.80, 0.36),
}
CAMPAIGNS = {
    "Paid Social": ["Garage nights", "Open road", "Retargeting"],
    "Paid Search": ["Brand", "Custom cruiser", "Bobber builds"],
    "Email": ["Newsletter", "Win-back"],
}
MODELS = {"Coalrunner": 18900, "Nightjar": 14900, "Long Mile": 22400}
BUYERS = ["Rider", "Dealer", "Club"]
COUNTRIES = ["United States", "Canada", "Brazil", "Germany", "Australia"]
REPS = ["Walt Braddock", "June Harlan", "Otis Vance", "Ruby Calloway", "Hank Sorrell"]
LINES = {"Frame": 38, "Engine": 39, "Paint": 36, "Assembly": 38}  # ideal minutes per unit
REASONS = ["Changeover", "Material shortage", "Machine failure", "Quality hold"]
MACHINES = {"WLD-01": "Frame", "WLD-02": "Frame", "ENG-01": "Engine",
            "ENG-02": "Engine", "PNT-01": "Paint", "ASM-01": "Assembly"}


def commercial(rng, days):
    ads, leads, bookings, deals = [], [], [], []
    for i, day in enumerate(days):
        weekend = day.dayofweek >= 5
        growth = 0.8 + 0.45 * i / len(days)
        season = 1 + 0.18 * np.sin(2 * np.pi * (day.dayofyear - 80) / 365)
        for ch, (volume, cpl, p_book, p_show, p_win) in CHANNELS.items():
            n = rng.poisson(volume * growth * season * (0.45 if weekend else 1.2))
            campaigns = CAMPAIGNS.get(ch, [None])
            picks = rng.choice(len(campaigns), n)
            if cpl:
                for c, name in enumerate(campaigns):
                    k = int((picks == c).sum())
                    spend = round(max(k, 0.4) * cpl * rng.normal(1, 0.12), 2)
                    clicks = int(max(k, 1) * rng.uniform(18, 30))
                    ads.append((day, ch, name, clicks * int(rng.integers(35, 60)), clicks, spend))
            # Reminders launched in March 2026 lift attendance.
            show = p_show + (0.06 if day >= pd.Timestamp("2026-03-01") else 0)
            for c in picks:
                lead_id = f"L{len(leads) + 1:06d}"
                ts = day + pd.Timedelta(minutes=int(rng.integers(7 * 60, 21 * 60)))
                campaign = campaigns[c]
                if campaign and rng.random() < 0.04:
                    campaign = None  # lost tracking
                buyer = str(rng.choice(BUYERS, p=[.62, .30, .08]))
                leads.append((lead_id, ts, ch if rng.random() > 0.08 else f" {ch.upper()}",
                              campaign, rng.choice(COUNTRIES, p=[.46, .17, .15, .12, .10]),
                              buyer.lower()))
                if rng.random() > p_book:
                    continue
                booking_id = f"B{len(bookings) + 1:06d}"
                booked = ts + pd.Timedelta(hours=float(rng.exponential(6)))
                wait = int(rng.integers(1, 12))
                meet = (booked.normalize() + pd.offsets.BDay(wait)) + pd.Timedelta(hours=int(rng.integers(9, 17)))
                if meet > pd.Timestamp(END):
                    status = "scheduled"
                elif rng.random() < np.clip(show + (5 - wait) * 0.018, 0, 1):
                    status = "attended"
                else:
                    status = str(rng.choice(["no_show", "cancelled"], p=[.65, .35]))
                bookings.append((booking_id, lead_id, booked, meet, status, str(rng.choice(REPS))))
                if status != "attended":
                    continue
                won = rng.random() < p_win
                closed = meet + pd.Timedelta(days=int(rng.integers(0, 21)))
                stage = "open" if closed > pd.Timestamp(END) else "won" if won else "lost"
                model = str(rng.choice(list(MODELS), p=[.45, .35, .2]))
                units = 1 if buyer == "Rider" else 2 + int(rng.poisson(2.0))
                amount = round(units * MODELS[model] * rng.uniform(0.9, 1.0), 2)
                deals.append((f"D{len(deals) + 1:06d}", booking_id, closed if stage != "open" else pd.NaT,
                              stage, model, units, amount))
    ads = pd.DataFrame(ads, columns="date channel campaign impressions clicks spend".split())
    leads = pd.DataFrame(leads, columns="lead_id created_at channel campaign country buyer".split())
    bookings = pd.DataFrame(bookings, columns="booking_id lead_id booked_at meeting_at status owner".split())
    deals = pd.DataFrame(deals, columns="deal_id booking_id closed_at stage model units amount".split())
    # The ad connector resends some days: exact duplicates in the raw layer.
    ads = pd.concat([ads, ads.sample(frac=0.03, random_state=SEED)], ignore_index=True)
    leads = pd.concat([leads, leads.sample(frac=0.015, random_state=SEED)], ignore_index=True)
    return ads, leads, bookings, deals


def factory(rng, days):
    """Hourly sensors with wear that builds up to a failure, plus daily production per line."""
    hours = pd.date_range(START, pd.Timestamp(END) + pd.Timedelta(hours=23), freq="h")
    sensors, failures = [], []
    for machine in MACHINES:
        wear, limit = 0.0, rng.uniform(0.85, 1.15)
        rate = 1 / (24 * rng.uniform(45, 80))
        rows = []
        for ts in hours:
            running = ts.dayofweek < 5 and 6 <= ts.hour < 22
            if running:
                wear += rate * 1.8 * rng.lognormal(0, 0.5)
            stress = max(wear - 0.45, 0) ** 2
            rows.append((ts, machine,
                         round((2.1 if running else 0.2) + running * 5.0 * stress + rng.normal(0, .35), 3),
                         round((58 if running else 24) + running * 22 * stress + rng.normal(0, 3.0), 2),
                         round((41 if running else 3) + running * 10 * stress + rng.normal(0, 2.2), 2)))
            sudden = running and rng.random() < 0.00012  # failures that no sensor announces
            if wear >= limit or sudden:
                failures.append((f"F{len(failures) + 1:04d}", machine, ts, int(rng.integers(90, 420)),
                                 "sudden" if sudden else "wear"))
                wear, limit = 0.0, rng.uniform(0.85, 1.15)
        sensors += rows
    sensors = pd.DataFrame(sensors, columns="ts machine vibration_mm_s temperature_c current_a".split())
    failures = pd.DataFrame(failures, columns="failure_id machine failed_at repair_minutes cause".split())

    lost = failures.assign(date=failures.failed_at.dt.normalize(), line=failures.machine.map(MACHINES))
    lost = lost.groupby(["date", "line"]).repair_minutes.sum().to_dict()
    production, stops = [], []
    for day in days[days.dayofweek < 5]:
        for line, ideal in LINES.items():
            minutes = {"Changeover": int(rng.gamma(3, 14)),
                       "Material shortage": int(rng.gamma(2, 45)) if rng.random() < 0.18 else 0,
                       "Machine failure": min(lost.get((day, line), 0), 420),
                       "Quality hold": int(rng.gamma(2, 20)) if rng.random() < 0.15 else 0}
            stops += [(day, line, r, m) for r, m in minutes.items() if m]
            run = 480 - min(sum(minutes.values()), 470)
            total = int(run / ideal * rng.uniform(0.90, 1.0))
            scrap = int(rng.binomial(total, 0.035))
            production.append((day, line, 480, ideal, total, scrap))
    production = pd.DataFrame(production, columns="date line planned_minutes ideal_minutes_per_unit total_units scrap_units".split())
    stops = pd.DataFrame(stops, columns="date line reason minutes".split())
    return sensors, failures, production, stops


def generate():
    rng = np.random.default_rng(SEED)
    days = pd.date_range(START, END)
    names = ["ads", "leads", "bookings", "deals", "sensors", "failures", "production", "downtime"]
    return dict(zip(names, commercial(rng, days) + factory(rng, days)))
