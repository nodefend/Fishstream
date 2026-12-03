"""Benchmark one-week food spending forecasts on a Fishstream ledger."""

import argparse
import json
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from statistics import mean, median

import sklearn
from sklearn.compose import TransformedTargetRegressor
from sklearn.neural_network import MLPRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

DAY = timedelta(days=1)
WEEK = timedelta(weeks=1)
LOOKBACK = 4
MIN_TRAIN = 3
SEEDS = (42, 1, 2, 3, 4)


@dataclass(frozen=True)
class Event:
    id: str
    day: date
    available_on: date
    kind: str
    category: str | None
    amount: int
    reverses: str | None


@dataclass(frozen=True)
class Coverage:
    observed_through: date
    confirmed_weeks: dict[date, date]

    @classmethod
    def read(cls, raw):
        observed_through = iso_date(raw["observed_through"])
        confirmed = {iso_date(week): iso_date(on) for week, on in raw["confirmed_weeks"].items()}
        for week, on in confirmed.items():
            if week.weekday() != 0 or not week + 6 * DAY <= on <= observed_through:
                raise ValueError(f"Invalid week confirmation: {week} on {on}")
        return cls(observed_through, confirmed)


def iso_date(value):
    parsed = date.fromisoformat(value)
    if parsed.isoformat() != value:
        raise ValueError(f"Expected YYYY-MM-DD, got {value!r}")
    return parsed


def monday(day):
    return day - day.weekday() * DAY


def read_ledger(snapshot):
    """Read one plan, or a Fishstream save containing that plan."""
    events = {}
    reversals = {}
    replaced = set()
    for row in snapshot.get("plan", snapshot)["transactions"]:
        transaction_id, kind, amount = row["id"], row["type"], row["amount"]
        if not isinstance(transaction_id, str) or not transaction_id or transaction_id in events:
            raise ValueError(f"Invalid or duplicate transaction ID: {transaction_id!r}")
        if kind not in ("expense", "income", "reversal") or type(amount) is not int or amount < 0:
            raise ValueError(f"Invalid transaction type or amount: {transaction_id}")
        day = iso_date(row["date"])
        available_on = max(day, iso_date(row.get("available_on", row["date"])))
        reverses, replaces = row.get("reverses"), row.get("replaces")
        if kind == "reversal":
            original = events.get(reverses)
            if (original is None or original.kind == "reversal" or reverses in reversals
                    or replaces is not None or original.amount != amount):
                raise ValueError(f"Invalid reversal: {transaction_id}")
            reversals[reverses] = available_on
        else:
            if reverses is not None:
                raise ValueError(f"Unexpected reversal reference: {transaction_id}")
            if replaces is not None:
                if replaces not in reversals or replaces in replaced or events[replaces].kind != kind:
                    raise ValueError(f"Invalid replacement: {transaction_id}")
                replaced.add(replaces)
                available_on = max(available_on, reversals[replaces])
        events[transaction_id] = Event(transaction_id, day, available_on, kind, row.get("category"), amount, reverses)
    return list(events.values())


def weekly_totals(events, coverage, through):
    """Compute only weeks confirmed by the cutoff, including confirmed zeroes."""
    known = [event for event in events if event.available_on <= through]
    reversed_ids = {event.reverses for event in known if event.kind == "reversal"}
    amounts = defaultdict(int)
    for event in known:
        if event.kind == "expense" and event.category == "food" and event.id not in reversed_ids:
            amounts[monday(event.day)] += event.amount
    return {week: amounts[week] for week, on in coverage.confirmed_weeks.items() if on <= through}


def lags(totals, target):
    weeks = [target - i * WEEK for i in range(LOOKBACK, 0, -1)]
    if all(week in totals for week in weeks):
        return [totals[week] for week in weeks]
    return None


def windows(totals):
    samples = {}
    for target in sorted(totals):
        inputs = lags(totals, target)
        if inputs is not None:
            samples[target] = (inputs, totals[target])
    return samples


def predict_mlp(train, inputs, seed):
    # Both scalers are new for each fit and only see the fold's training rows.
    pipeline = make_pipeline(
        StandardScaler(),
        MLPRegressor(hidden_layer_sizes=(4,), solver="lbfgs", alpha=0.1, max_iter=2000, random_state=seed),
    )
    model = TransformedTargetRegressor(regressor=pipeline, transformer=StandardScaler())
    train_x, train_y = zip(*train.values())
    model.fit(train_x, train_y)
    return max(0.0, float(model.predict([inputs])[0]))


def score(folds):
    if not folds:
        return {"scored": 0, "median_mae_vnd": None, "mlp_mae_vnd_by_seed": None}
    return {
        "scored": len(folds),
        "test_target_first": folds[0]["target_week"],
        "test_target_last": folds[-1]["target_week"],
        "train_target_first": min(fold["train_target_first"] for fold in folds),
        "train_target_last": max(fold["train_target_last"] for fold in folds),
        "median_mae_vnd": mean(abs(fold["actual_vnd"] - fold["median_vnd"]) for fold in folds),
        "mlp_mae_vnd_by_seed": {
            seed: mean(abs(fold["actual_vnd"] - fold["mlp_vnd_by_seed"][seed]) for fold in folds) for seed in SEEDS
        },
    }


def evaluate(events, coverage, holdout_weeks):
    # The final slice is based on the calendar, so a missing holdout week never backfills from development.
    final_week = monday(coverage.observed_through - 6 * DAY)
    holdout_start = final_week - (holdout_weeks - 1) * WEEK
    final_totals = weekly_totals(events, coverage, coverage.observed_through)
    eligible = windows(final_totals)
    folds = {"development": [], "holdout": []}
    skipped = []
    for target, (_, actual) in eligible.items():
        forecast_cutoff = target - DAY
        observed = weekly_totals(events, coverage, forecast_cutoff)
        inputs = lags(observed, target)
        if inputs is None:
            skipped.append({"target_week": target, "reason": "input_week_unconfirmed_at_forecast"})
            continue
        phase = "development" if target < holdout_start else "holdout"
        # Final evaluation uses the training set frozen before the holdout.
        # The lag inputs can still include already observed weeks within the holdout.
        train_cutoff = min(forecast_cutoff, holdout_start - DAY)
        train = windows(observed if train_cutoff == forecast_cutoff else weekly_totals(events, coverage, train_cutoff))
        if len(train) < MIN_TRAIN:
            skipped.append({"target_week": target, "reason": "insufficient_training", "train_samples": len(train)})
            continue
        folds[phase].append({
            "target_week": target, "forecast_cutoff": forecast_cutoff, "train_cutoff": train_cutoff,
            "train_target_first": min(train), "train_target_last": max(train), "train_samples": len(train),
            "inputs_vnd": inputs, "actual_vnd": actual, "median_vnd": median(inputs),
            "mlp_vnd_by_seed": {seed: predict_mlp(train, inputs, seed) for seed in SEEDS},
        })

    weeks_seen = [monday(event.day) for event in events if event.available_on <= coverage.observed_through]
    weeks_seen.extend(final_totals)
    first_week = min(weeks_seen, default=monday(coverage.observed_through))
    count = (monday(coverage.observed_through) - first_week) // WEEK + 1
    weeks = [first_week + i * WEEK for i in range(count)]
    return {
        "observed_through": coverage.observed_through,
        "holdout_start": holdout_start,
        "primary_seed": SEEDS[0],
        "complete_weeks": len(final_totals),
        "confirmed_zero_weeks": sum(total == 0 for total in final_totals.values()),
        "unconfirmed_weeks": len(weeks) - len(final_totals),
        "weekly_vnd": {week.isoformat(): final_totals.get(week) for week in weeks},
        "eligible_windows": len(eligible),
        "skipped_origins": skipped,
        **{phase: {**score(rows), "folds": rows} for phase, rows in folds.items()},
    }


def synthetic_example():
    """Artificial expenses with 12 explicitly confirmed weeks and one confirmed zero."""
    first = date(2026, 9, 7)
    amounts = (450_000, 510_000, 465_000, 540_000, 0, 490_000,
               535_000, 520_000, 570_000, 550_000, 585_000, 565_000)
    rows = [
        {"id": "partial-start", "type": "expense", "category": "food", "date": "2026-09-02", "amount": 50_000},
        {"id": "partial-end", "type": "expense", "category": "food", "date": "2026-11-30", "amount": 90_000},
    ]
    confirmed = {}
    for i, amount in enumerate(amounts):
        week = first + i * WEEK
        confirmed[week] = week + 6 * DAY
        if amount:
            for offset, value in ((0, amount // 2), (6, amount - amount // 2)):
                rows.append({
                    "id": f"food-{i}-{offset}", "type": "expense", "category": "food",
                    "date": (week + offset * DAY).isoformat(), "amount": value,
                })
    return read_ledger({"transactions": rows}), Coverage(date(2026, 11, 30), confirmed)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--demo", action="store_true", help="use generated synthetic data")
    source.add_argument("--ledger", type=Path, help="JSON ledger or save for one Fishstream profile")
    parser.add_argument("--coverage", type=Path, help="JSON with observed_through and confirmed_weeks")
    parser.add_argument("--holdout-weeks", type=int, default=2, help="number of latest full calendar weeks held out")
    args = parser.parse_args()
    if bool(args.ledger) != bool(args.coverage):
        parser.error("--ledger and --coverage are required together")
    if args.holdout_weeks < 1:
        parser.error("--holdout-weeks must be positive")
    try:
        if args.demo:
            events, coverage = synthetic_example()
        else:
            events, coverage = read_ledger(read_json(args.ledger)), Coverage.read(read_json(args.coverage))
        report = evaluate(events, coverage, args.holdout_weeks)
    except (OSError, AttributeError, KeyError, TypeError, ValueError) as error:
        parser.error(str(error))
    print(json.dumps({
        "source": "synthetic" if args.demo else "supplied_ledger",
        "sklearn": sklearn.__version__,
        **report,
    }, indent=2, default=date.isoformat))


if __name__ == "__main__":
    main()
