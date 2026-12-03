import { createSampleDishes } from '../src/data/sample-dishes.js';
import { answerUserQuery } from '../src/explain/chat-assistant.js';
import { deepEqual, equal } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

const monthly = 'Lập thực đơn 30 ngày cho 2 người, ngân sách 3 triệu, mỗi ngày ăn trưa và tối, tránh tôm.';
const swap = 'Đổi bữa tối ngày 23/12 giúp mình.';
const target = '2026-12-23:dinner';
const ask = async (app, question) => {
  await app.fill('chat-question', question);
  await app.click('chat-send');
  return app.$('[data-part="chat-messages"]').lastElementChild;
};
const preview = (app) => app.dialog('menu-preview');
const action = (app) => app.$('[data-part="chat-messages"]').lastElementChild.querySelector('[data-action="chat-action"]');
const others = (meals) => meals.filter(({ id }) => id !== target);

async function createMonthly(app) {
  await app.click('chat-toggle');
  await ask(app, monthly);
  action(app).click();
  await tick();
  await app.click('menu-apply');
}

uiTest('chat lập thực đơn: 60 bữa cho 2 người, tổng 3 triệu, tránh tôm, chỉ lưu khi áp dụng', async (app) => {
  const before = app.state().plan;
  const writes = app.storage.writes;
  await app.click('chat-toggle');
  const answer = await ask(app, monthly);
  has(answer.textContent, '3.000.000 đ là tổng cho cả kỳ và tất cả người ăn');
  action(app).click();
  equal(preview(app).open, true);
  const details = app.$('[data-part="chat-menu-plan"]').textContent;
  has(details, '22/12/2026');
  has(details, '20/01/2027');
  has(details, '2 người');
  has(details, 'Trưa, Tối · 60 bữa');
  equal(preview(app).querySelectorAll('[data-preview-meal]').length, 60);
  equal(app.state().plan.menu, undefined);
  await app.click('menu-cancel');
  deepEqual(app.state().plan, before);
  equal(app.storage.writes, writes);

  await app.click('chat-toggle');
  action(app).click();
  const apply = preview(app).querySelector('[data-action="menu-apply"]');
  apply.click();
  apply.click();
  await tick();
  equal(app.storage.writes, writes + 1);
  app.reopen();
  const { plan, menu } = app.state();
  equal(menu.meals.length, 60);
  equal(menu.budget, 3_000_000);
  equal(menu.summary.total <= menu.budget, true);
  equal(menu.people, 2);
  deepEqual(menu.avoid.ingredients, ['tôm']);
  const dishes = new Map(createSampleDishes().map((dish) => [dish.id, dish]));
  equal(menu.meals.every(({ dishId }) => !dishes.get(dishId).ingredients.includes('tôm')), true);
  deepEqual(plan.transactions, before.transactions);
  equal(plan.balance, before.balance);
});

uiTest('chat lập thực đơn: hỏi đúng thông tin thiếu, giữ ngày, người và món tránh qua nhiều tin', async (app) => {
  await app.click('chat-toggle');
  has((await ask(app, 'Tôi muốn lập thực đơn cho hai người, bắt đầu ngày 23/12, tránh tôm.')).textContent, 'bao nhiêu ngày');
  has((await ask(app, '30')).textContent, 'Ngân sách tổng');
  equal(action(app), null);
  has((await ask(app, '3 triệu/người')).textContent, 'Ngân sách tổng');
  has((await ask(app, '3 triệu')).textContent, 'bữa nào');
  equal(action(app), null);
  has((await ask(app, 'trưa hay tối')).textContent, 'bữa nào');
  has((await ask(app, 'trưa và tối')).textContent, '23/12/2026');
  action(app).click();
  await app.click('menu-apply');
  const { menu } = app.state();
  deepEqual([menu.startDate, menu.days, menu.people, menu.budget, menu.slots, menu.avoid.ingredients],
    ['2026-12-23', 30, 2, 3_000_000, ['lunch', 'dinner'], ['tôm']]);
});

uiTest('chat lập thực đơn: tên cần tránh chưa rõ thì hỏi, không đưa phương án bỏ qua sở thích', async (app) => {
  await app.click('chat-toggle');
  has((await ask(app, monthly.replace('tôm', 'tôm và đồ biển lạ'))).textContent, 'Danh mục chưa nhận diện “đồ biển lạ”');
  equal(action(app), null);
  has((await ask(app, '3 triệu')).textContent, 'Danh mục chưa nhận diện');
  equal(action(app), null);
  has((await ask(app, 'cá')).textContent, 'Bấm để xem trước');
  action(app).click();
  await app.click('menu-apply');
  deepEqual(app.state().menu.avoid.ingredients.sort(), ['cá', 'tôm']);
});

uiTest('chat lập thực đơn: tránh đứng trước các trường khác vẫn được giữ, tránh thiếu tên thì hỏi', async (app) => {
  await app.click('chat-toggle');
  has((await ask(app, 'Lập thực đơn 2 ngày, tránh, cho 1 người, ngân sách 300k, ăn trưa.')).textContent, 'mục cần tránh');
  equal(action(app), null);
  await ask(app, 'tôm');
  action(app).click();
  await app.click('menu-apply');
  deepEqual(app.state().menu.avoid.ingredients, ['tôm']);
});

uiTest('chat lập thực đơn: hỏi lại số người mơ hồ và thời điểm tương đối chưa rõ', async (app) => {
  await app.click('chat-toggle');
  has((await ask(app, 'Tôi muốn lập thực đơn 5 ngày cho 2 hay 3 người từ tuần sau, ngân sách 1 triệu, ăn trưa.')).textContent,
    'bao nhiêu người');
  has((await ask(app, 'Hai người')).textContent, 'bắt đầu ngày nào');
  await ask(app, '23/12/2026');
  action(app).click();
  const details = app.$('[data-part="chat-menu-plan"]').textContent;
  has(details, '23/12/2026 đến 27/12/2026');
  has(details, 'Trưa · 5 bữa');
  await app.click('menu-cancel');
});

uiTest('chat lập thực đơn: ngân sách thấp hiện số thiếu và không có nút áp dụng', async (app) => {
  const before = app.state().plan;
  const writes = app.storage.writes;
  await app.click('chat-toggle');
  await ask(app, monthly.replace('3 triệu', '1.000 đ'));
  action(app).click();
  has(preview(app).textContent, 'để xếp các bữa trong kỳ');
  equal(preview(app).querySelector('[data-action="menu-apply"]').hidden, true);
  await app.click('menu-cancel');
  equal(app.storage.writes, writes);
  deepEqual(app.state().plan, before);
});

uiTest('chat lập thực đơn: báo thay thực đơn và chặn thay khi có bữa đã ăn hoặc đã bỏ', async (app) => {
  await createMonthly(app);
  const before = app.state().plan;
  await app.click('chat-toggle');
  await ask(app, monthly);
  action(app).click();
  has(app.$('[data-part="chat-menu-replacement"]').textContent, 'thay toàn bộ thực đơn đang lưu');
  await app.click('menu-cancel');
  deepEqual(app.state().plan, before);

  for (const status of ['eaten', 'skipped']) {
    const key = 'fishstream:v1:demo-student:2026-12-22';
    const saved = JSON.parse(app.storage.getItem(key));
    saved.plan.menu.meals[0].status = status;
    app.storage.setItem(key, JSON.stringify(saved));
    app.reopen();
    const writes = app.storage.writes;
    await app.click('chat-toggle');
    await ask(app, monthly);
    action(app).click();
    has(preview(app).textContent, 'Xem đề xuất xếp lại');
    equal(preview(app).querySelector('[data-action="menu-apply"]').hidden, true);
    await app.click('menu-cancel');
    equal(app.storage.writes, writes);
  }
});

uiTest('chat đổi món: hỏi ngày và buổi qua nhiều lượt, chỉ đổi đúng bữa rồi đọc lại bản lưu', async (app) => {
  await createMonthly(app);
  const before = app.state().plan;
  const writes = app.storage.writes;
  await app.click('chat-toggle');
  has((await ask(app, 'Đổi món giúp mình')).textContent, 'đổi một bữa cụ thể hay xếp lại');
  has((await ask(app, 'Một bữa cụ thể')).textContent, 'ngày nào');
  has((await ask(app, '23/12')).textContent, 'bữa sáng, trưa hay tối');
  await ask(app, 'bữa tối');
  action(app).click();
  has(app.$('[data-part="swap-meal"]').textContent, '23/12/2026 · Tối');
  has(app.$('[data-part="swap-before"]').textContent, 'Món cũ');
  has(app.$('[data-part="swap-after"]').textContent, 'Món thay thế');
  has(app.$('[data-part="swap-difference"]').textContent, 'Chênh lệch');
  has(app.$('[data-part="swap-total"]').textContent, 'Tổng dự kiến cả kỳ');
  await app.click('menu-cancel');
  deepEqual(app.state().plan, before);
  await app.click('chat-toggle');
  await ask(app, swap);
  action(app).click();
  await app.click('menu-apply');
  app.reopen();
  const after = app.state().plan;
  const dish = ({ menu }) => menu.meals.find(({ id }) => id === target).dishId;
  equal(dish(before) === dish(after), false);
  deepEqual(others(before.menu.meals), others(after.menu.meals));
  deepEqual(after.transactions, before.transactions);
  equal(after.balance, before.balance);
  equal(app.storage.writes, writes + 1);
});

uiTest('chat đổi món: ngày không hợp lệ, thiếu buổi và ngày ngoài kỳ được giải thích', async (app) => {
  await createMonthly(app);
  await app.click('chat-toggle');
  has((await ask(app, 'Đổi bữa tối ngày 31/02 giúp mình.')).textContent, 'ngày nào');
  has((await ask(app, '01/11')).textContent, 'Không có bữa khớp');
  equal(action(app), null);
  await app.click('chat-clear');
  has((await ask(app, 'Đổi món ngày 23/12 giúp mình.')).textContent, 'Chọn một buổi');
  equal(action(app), null);
});

uiTest('chat đổi món: giải thích riêng bữa đã ăn và đã bỏ', async (app) => {
  await createMonthly(app);
  for (const status of ['eaten', 'skipped']) {
    const key = 'fishstream:v1:demo-student:2026-12-22';
    const saved = JSON.parse(app.storage.getItem(key));
    saved.plan.menu.meals.find(({ id }) => id === target).status = status;
    app.storage.setItem(key, JSON.stringify(saved));
    app.reopen();
    await app.click('chat-toggle');
    has((await ask(app, swap)).textContent, status === 'eaten' ? 'đã ăn' : 'đã bỏ');
    equal(action(app), null);
  }
});

uiTest('chat thực đơn: chặn nút cũ sau câu mới hoặc thay đổi kế hoạch', async (app) => {
  await app.click('chat-toggle');
  await ask(app, monthly);
  const old = action(app);
  await ask(app, 'Hôm nay tiêu được bao nhiêu?');
  old.click();
  equal(preview(app).open, false);
  has(app.$('[data-part="chat-messages"]').lastElementChild.textContent, 'Câu trả lời này đã cũ');

  await ask(app, monthly);
  const oldRevision = action(app);
  await app.click('chat-close');
  await app.go('settings');
  await app.fill('settings-balance', '3900000');
  await app.click('settings-save');
  const writes = app.storage.writes;
  await app.click('chat-toggle');
  oldRevision.click();
  equal(preview(app).open, false);
  has(app.$('[data-part="message"]').textContent, 'kế hoạch đã thay đổi');
  equal(app.storage.writes, writes);
});

uiTest('chat thực đơn: đề xuất đã mở bị chặn khi tab khác lưu hoặc khi đổi hồ sơ', async (app) => {
  await app.click('chat-toggle');
  await ask(app, monthly);
  const button = action(app);
  button.click();
  const outside = app.newStore();
  const result = outside.saveSettings({ balanceText: '3900000', reserveText: '500000' });
  equal(result.status, 'committed');
  const writes = app.storage.writes;
  await app.click('menu-apply');
  equal(app.storage.writes, writes);
  equal(outside.getState().plan.menu, undefined);
  has(app.$('[data-part="message"]').textContent, 'tính lại đề xuất');

  app.reopen();
  button.click();
  equal(preview(app).open, false);
});

uiTest('chat thực đơn: câu phủ định và trích dẫn không mở tác vụ', async (app) => {
  await app.click('chat-toggle');
  for (const question of [`Đừng ${monthly}`, `“${monthly}”`, 'Không đổi bữa tối ngày 23/12.']) {
    await ask(app, question);
    equal(action(app), null);
  }
  equal(preview(app).open, false);
});

uiTest('chat đổi món: nếu dữ liệu có nhiều bữa khớp thì hỏi năm', async (app) => {
  const state = app.state();
  state.plan.menu = {
    meals: ['2026-12-23', '2027-12-23'].map((date) => ({ id: `${date}:dinner`, date, slot: 'dinner', status: 'planned' })),
  };
  const reply = answerUserQuery(swap, state, { menuCatalog: () => [] });
  has(reply.text, 'Có nhiều bữa khớp');
  has(reply.text, 'Nhập cả năm');
  equal(reply.action, undefined);
});
