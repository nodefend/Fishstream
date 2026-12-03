import unittest
from datetime import date
from unittest.mock import patch

from food_forecast import (
    DAY, SEEDS, WEEK, Coverage, evaluate, read_ledger, synthetic_example, weekly_totals, windows,
)


def food(transaction_id, day, amount, **fields):
    return {"id": transaction_id, "type": "expense", "category": "food", "date": day, "amount": amount, **fields}


class WeeklyTotalsTest(unittest.TestCase):
    def test_only_effective_food_expenses_and_monday_sunday_boundaries(self):
        rows = [
            food("paid", "2026-12-28", 1000, plannedItemId="living"),
            food("old", "2027-01-03", 5_000),
            {"id": "reverse-old", "type": "reversal", "date": "2027-01-04", "amount": 5_000, "reverses": "old"},
            food("edited", "2027-01-03", 3_000, replaces="old"),
            food("next-week", "2027-01-04", 12_000),
            {**food("other", "2027-01-03", 200), "category": "transport"},
            {**food("income", "2027-01-03", 300), "type": "income"},
        ]
        weeks = (date(2026, 12, 28), date(2027, 1, 4))
        end = date(2027, 1, 10)
        coverage = Coverage(end, {week: week + 6 * DAY for week in weeks})
        events = read_ledger({"plan": {"transactions": rows}})
        self.assertEqual(weekly_totals(events, coverage, end), dict(zip(weeks, (4_000, 12_000))))

    def test_later_reversal_edit_and_late_entry_only_appear_once_known(self):
        events = read_ledger({"transactions": [
            food("original", "2026-11-02", 100),
            {"id": "reverse", "type": "reversal", "date": "2026-11-08", "available_on": "2026-11-10",
             "amount": 100, "reverses": "original"},
            food("replacement", "2026-11-02", 250, replaces="original"),
            food("late-entry", "2026-11-07", 50, available_on="2026-11-11"),
        ]})
        week = date(2026, 11, 2)
        coverage = Coverage(date(2026, 11, 11), {week: date(2026, 11, 8)})
        for day, expected in [(8, 100), (9, 100), (10, 250), (11, 300)]:
            with self.subTest(day=day):
                self.assertEqual(weekly_totals(events, coverage, date(2026, 11, day)), {week: expected})

    def test_confirmed_zero_is_a_sample_but_gap_excludes_input_and_target(self):
        first = date(2026, 9, 7)
        gap = first + 5 * WEEK
        end = first + 11 * WEEK
        coverage = Coverage(end, {first + i * WEEK: first + i * WEEK + 6 * DAY
                                  for i in range(11) if i != 5})
        samples = windows(weekly_totals([], coverage, end))
        self.assertEqual(samples, {
            first + 4 * WEEK: ([0, 0, 0, 0], 0),
            first + 10 * WEEK: ([0, 0, 0, 0], 0),
        })
        self.assertNotIn(gap, samples)

    def test_rejects_non_monday_open_and_unobserved_confirmations(self):
        for week, confirmation in [("2026-11-03", "2026-11-10"),
                                   ("2026-11-02", "2026-11-07"),
                                   ("2026-11-02", "2026-11-10")]:
            with self.subTest(week=week, confirmation=confirmation):
                with self.assertRaises(ValueError):
                    Coverage.read({"observed_through": "2026-11-09", "confirmed_weeks": {week: confirmation}})

    def test_rejects_duplicate_ids(self):
        row = food("once", "2026-11-05", 30_000)
        with self.assertRaisesRegex(ValueError, "duplicate"):
            read_ledger({"transactions": [row, row]})


class WalkForwardTest(unittest.TestCase):
    def test_training_and_both_predictions_use_correct_folds(self):
        events, coverage = synthetic_example()
        with patch("food_forecast.predict_mlp", return_value=0) as predictor:
            report = evaluate(events, coverage, 2)
        dev, holdout = report["development"], report["holdout"]
        self.assertEqual((dev["scored"], holdout["scored"]), (3, 2))
        self.assertEqual((report["complete_weeks"], report["eligible_windows"]), (12, 8))
        self.assertEqual((report["confirmed_zero_weeks"], report["unconfirmed_weeks"]), (1, 2))
        self.assertAlmostEqual(dev["median_mae_vnd"], 31_666.67, places=2)
        self.assertEqual(holdout["median_mae_vnd"], 23_750)
        self.assertEqual(holdout["mlp_mae_vnd_by_seed"][42], 575_000)

        folds = dev["folds"] + holdout["folds"]
        self.assertEqual([fold["train_samples"] for fold in folds], [3, 4, 5, 6, 6])
        self.assertEqual(predictor.call_count, len(folds) * len(SEEDS))
        for index, call in enumerate(predictor.call_args_list):
            train, inputs, seed = call.args
            fold = folds[index // len(SEEDS)]
            self.assertEqual(inputs, fold["inputs_vnd"])
            self.assertEqual(seed, SEEDS[index % len(SEEDS)])
            self.assertTrue(all(target + 6 * DAY <= fold["train_cutoff"] for target in train))
            self.assertLess(max(train), report["holdout_start"])
        self.assertEqual(holdout["folds"][1]["inputs_vnd"][-1], holdout["folds"][0]["actual_vnd"])

    def test_late_week_confirmation_removes_its_forecast_and_prevents_early_training(self):
        events, coverage = synthetic_example()
        confirmed = {**coverage.confirmed_weeks, date(2026, 10, 19): date(2026, 10, 26)}
        with patch("food_forecast.predict_mlp", return_value=0):
            report = evaluate(events, Coverage(coverage.observed_through, confirmed), 2)
        self.assertIn({"target_week": date(2026, 10, 26), "reason": "input_week_unconfirmed_at_forecast"},
                      report["skipped_origins"])
        self.assertEqual(report["development"]["test_target_first"], date(2026, 11, 2))

    def test_missing_final_week_does_not_pull_development_into_holdout(self):
        events, coverage = synthetic_example()
        del coverage.confirmed_weeks[date(2026, 11, 23)]
        with patch("food_forecast.predict_mlp", return_value=0):
            report = evaluate(events, coverage, 2)
        self.assertEqual(report["holdout_start"], date(2026, 11, 16))
        self.assertEqual(report["holdout"]["scored"], 1)
        self.assertEqual(report["weekly_vnd"]["2026-11-23"], None)

    def test_unconfirmed_history_produces_no_sample_or_score(self):
        events, coverage = synthetic_example()
        report = evaluate(events, Coverage(coverage.observed_through, {}), 2)
        self.assertEqual(report["complete_weeks"], 0)
        self.assertEqual(report["eligible_windows"], 0)
        self.assertEqual(report["holdout"]["scored"], 0)
        self.assertIsNone(report["holdout"]["median_mae_vnd"])
        self.assertIsNone(report["holdout"]["mlp_mae_vnd_by_seed"])


if __name__ == "__main__":
    unittest.main()
