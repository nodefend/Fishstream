import { createStore } from './app/store.js';
import { createStudentPlan } from './data/sample-student.js';
import { mountApp } from './ui/app.js';

const basePlan = createStudentPlan();
mountApp(document.querySelector('#app'), {
  store: createStore({ basePlan }),
  sampleItemIds: basePlan.plannedItems.map(({ id }) => id),
});
