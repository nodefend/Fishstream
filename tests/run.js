const report = { results: [], cases: [] };

try {
  // Nạp động để lỗi import cũng được báo là test sai.
  const { runAll } = await import('./harness.js');
  await import('./money.test.js');
  await import('./budget.test.js');
  await import('./budget-balance.test.js');
  await import('./salary-delay.test.js');
  await import('./purchase-delay.test.js');
  await import('./expense-reduction.test.js');
  await import('./recurring.test.js');
  await import('./demo-onboarding.test.js');
  await import('./draft.test.js');
  await import('./goal.test.js');
  await import('./savings.test.js');
  await import('./chat-assistant.test.js');
  await import('./assistant.test.js');
  const { runMenuCases } = await import('./menu.test.js');
  await import('./food-menu.test.js');
  await import('./trial7.test.js');
  await import('./trial7-ui.test.js');
  await import('./trial7-replan.test.js');
  await import('./meal-swap.test.js');
  await import('./ingredients.test.js');
  await import('./meal-preferences.test.js');
  await import('./store.test.js');
  await import('./item.test.js');
  await import('./payment.test.js');
  await import('./partial-payment.test.js');
  await import('./goal-store.test.js');
  await import('./goal-progress.test.js');
  await import('./ledger-correction.test.js');
  await import('./reload.test.js');
  await import('./ui.test.js');
  await import('./item-ui.test.js');
  await import('./payment-ui.test.js');
  await import('./partial-payment-ui.test.js');
  await import('./goal-ui.test.js');
  await import('./ledger-ui.test.js');
  await import('./dialog-close.test.js');
  await import('./savings-ui.test.js');
  await import('./chat-ui.test.js');
  await import('./chat-meal.test.js');
  await import('./chat-trial.test.js');
  await import('./sync.test.js');
  await import('./stage7-integration.test.js');
  report.results = await runAll();

  // Kết quả thật của ba ca demo, in ra để đối chiếu.
  const { calculateBudget } = await import('../src/core/budget.js');
  const { createStudentPlan } = await import('../src/data/sample-student.js');
  const { evaluateDraft, startNewItem } = await import('../src/simulation/draft.js');
  const plan = createStudentPlan();
  report.cases.push({ name: 'Kế hoạch gốc', result: calculateBudget(plan) });
  for (const amount of [800_000, 1_200_000]) {
    const draft = startNewItem(plan, { id: 'demo', name: 'Món thử', amount });
    report.cases.push({ name: `Thử ${amount}`, result: evaluateDraft(plan, draft).trial });
  }
  const { runAcceptanceCases } = await import('./acceptance-cases.js');
  report.cases.push(...runAcceptanceCases(), ...runMenuCases());
} catch (error) {
  report.results.push({ name: 'Nạp và chạy bộ test', ok: false, error: String(error) });
}

const failed = report.results.filter(({ ok }) => !ok).length;
document.querySelector('#summary').textContent =
  `${report.results.length - failed} đạt, ${failed} sai`;
document.querySelector('#summary').className = failed ? 'fail' : '';
document.querySelector('#cases').textContent =
  report.cases.map(({ name, result }) => `${name}: ${JSON.stringify(result)}`).join('\n');
for (const { name, ok, error } of report.results) {
  const row = document.createElement('li');
  row.className = ok ? '' : 'fail';
  row.textContent = ok ? `Đạt: ${name}` : `Sai: ${name} (${error})`;
  document.querySelector('#results').append(row);
}

if (new URLSearchParams(location.search).has('report')) {
  await fetch('/__report', { method: 'POST', body: JSON.stringify(report) });
}
