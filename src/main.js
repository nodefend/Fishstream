import { createStore } from './app/store.js';
import { createCarGoalTemplate } from './data/sample-car-goal.js';
import { createRecurringStudentPlan, sampleRecurringHistory } from './data/sample-recurring.js';
import { mountApp } from './ui/app.js';

const basePlan = createRecurringStudentPlan();
mountApp(document.querySelector('#app'), {
  store: createStore({ basePlan, goalTemplate: createCarGoalTemplate(), recurringHistory: sampleRecurringHistory }),
  sampleItemIds: basePlan.plannedItems.map(({ id }) => id),
});
