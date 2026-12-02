import { createStore } from './app/store.js';
import { createCarGoalTemplate } from './data/sample-car-goal.js';
import { createStudentPlan } from './data/sample-student.js';
import { mountApp } from './ui/app.js';
import { createAgentClient } from './agent/client.js';

const basePlan = createStudentPlan();
mountApp(document.querySelector('#app'), {
  store: createStore({ basePlan, goalTemplate: createCarGoalTemplate() }),
  sampleItemIds: basePlan.plannedItems.map(({ id }) => id),
  chatAgent: createAgentClient(),
});
