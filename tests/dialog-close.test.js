import { deepEqual, equal } from './harness.js';
import { has, holdCloses, tick, uiTest } from './ui-helper.js';

// Mọi test ở đây dựng cùng một thứ tự: hộp của lượt A đóng, lượt B mở, rồi close của A mới tới.

const itemNames = ({ state }) => state().plan.plannedItems
  .filter(({ status }) => status !== 'dismissed').slice(2).map(({ name, amount }) => `${name} ${amount}`);

/** Chạy before khi close bị giữ, during khi lượt B đang mở, rồi phát close của lượt A. */
async function late(app, before, during, count) {
  const held = holdCloses();
  try {
    await before();
    equal(held.count, count, 'số close của lượt A đã bị giữ');
    await during();
  } finally {
    held.release();
  }
}
async function openB(app, text = '50.000') {
  await app.click('try');
  equal(app.dialog('trial').open, true, 'lượt B đã mở');
  await app.type(text);
}
function checkB(app, amount = 50_000) {
  equal(app.dialog('trial').open, true, 'lượt B vẫn mở');
  equal(app.state().trial?.draft.item.amount, amount);
  equal(app.$('[data-action="commit"]').disabled, false);
}

// Màn thử

for (const [label, price, count] of [['đủ dự phòng', '100.000', 1], ['có cảnh báo thiếu tiền', '800.000', 2]]) {
  uiTest(`close muộn: chốt lượt A (${label}), lượt B vẫn mở, giữ nháp và chốt được`, async (app) => {
    await late(app, () => app.commit(price), () => openB(app), count);
    checkB(app);
    equal(app.$('#trial-price').value, '50.000');
    equal(app.$('#trial-name').value, 'Khoản muốn mua 2');
    await app.click('commit');
    if (app.dialog('confirm').open) await app.click('accept');
    deepEqual(itemNames(app), [`Khoản muốn mua ${Number(price.replace('.', ''))}`, 'Khoản muốn mua 2 50000']);
    equal(app.storage.writes, 2);
  });
}

uiTest('close muộn: chốt lượt A rồi sửa khoản ở lượt B', async (app) => {
  await late(app, () => app.commit('100.000'), async () => {
    await app.edit('item-1');
    await app.type('150.000');
  }, 1);
  checkB(app, 150_000);
  await app.click('commit');
  deepEqual(itemNames(app), ['Khoản muốn mua 150000']);
});

for (const [label, close] of [
  ['Hủy', (app) => app.$('[data-action="cancel"]').click()],
  ['đóng hộp như Escape', (app) => app.dialog('trial').close()],
]) {
  uiTest(`close muộn: ${label} lượt A rồi mở lượt B ngay`, async (app) => {
    await app.click('try');
    await app.type('800.000');
    await late(app, async () => { close(app); await tick(); }, () => openB(app), 1);
    checkB(app);
    equal(app.$('#trial-price').value, '50.000');
    await app.click('commit');
    deepEqual(itemNames(app), ['Khoản muốn mua 50000']);
  });

  uiTest(`close muộn: ${label} ở lượt B chỉ bỏ nháp B, tiêu điểm về nút đã mở`, async (app) => {
    await app.commit('100.000');
    await late(app, () => app.commit('200.000'), async () => {
      await app.edit('item-1');
      await app.type('150.000');
    }, 1);
    const { writes } = app.storage;
    close(app);
    await tick();
    equal(app.dialog('trial').open, false);
    equal(app.state().trial, null);
    deepEqual(itemNames(app), ['Khoản muốn mua 100000', 'Khoản muốn mua 2 200000']);
    equal(app.storage.writes, writes);
    equal(document.activeElement, app.$('[data-edit="item-1"]'));
    await app.click('try');
    close(app);
    await tick();
    equal(document.activeElement, app.$('[data-action="try"]'));
  });
}

uiTest('close muộn: đóng cả A và B trước khi close của A tới: cả hai nháp đều bỏ', async (app) => {
  await app.click('try');
  await late(app, () => app.click('cancel'), async () => {
    await openB(app);
    await app.click('cancel');
  }, 1);
  equal(app.state().trial, null);
  equal(app.dialog('trial').open, false);
  deepEqual(itemNames(app), []);
  equal(document.activeElement, app.$('[data-action="try"]'));
});

// Thao tác khác ngay sau khi hủy

uiTest('close muộn: hủy lượt thử rồi thanh toán ngay', async (app) => {
  await app.commit('100.000');
  await app.click('try');
  await late(app, () => app.click('cancel'), async () => {
    app.$('[data-pay="item-1"]').click();
    equal(app.dialog('pay').open, true);
  }, 1);
  equal(app.dialog('pay').open, true);
  await app.click('pay-accept');
  equal(app.main('balance'), '3.900.000 đ');
});

uiTest('close muộn: hủy lượt thử rồi xóa khoản ngay', async (app) => {
  await app.commit('100.000');
  await app.click('try');
  await late(app, () => app.click('cancel'), async () => {
    app.$('[data-remove="item-1"]').click();
    await app.click('remove-accept');
    deepEqual(itemNames(app), []);
  }, 1);
  deepEqual(itemNames(app), []);
});

uiTest('close muộn: hủy lượt thử rồi sửa khoản ngay', async (app) => {
  await app.commit('100.000');
  await app.click('try');
  await late(app, () => app.click('cancel'), async () => {
    await app.edit('item-1');
    equal(app.dialog('trial').open, true);
    await app.type('150.000');
  }, 1);
  checkB(app, 150_000);
  await app.click('commit');
  deepEqual(itemNames(app), ['Khoản muốn mua 150000']);
});

uiTest('close muộn: hủy lượt thử rồi lưu thiết lập ngay', async (app) => {
  await app.click('try');
  await late(app, () => app.click('cancel'), async () => {
    await app.go('settings');
    await app.fill('settings-balance', '5.000.000');
    await app.click('settings-save');
  }, 1);
  equal(app.main('balance'), '5.000.000 đ');
});

uiTest('close muộn: hủy lượt thử rồi mở mục tiêu ngay, và ngược lại', async (app) => {
  await app.click('try');
  await late(app, () => app.click('cancel'), () => app.click('overview-goal'), 1);
  equal(app.dialog('goal').open, true);
  equal(app.state().goalDraft !== null, true);
  await late(app, () => app.click('goal-cancel'), async () => {
    await app.go('overview');
    await openB(app);
  }, 1);
  checkB(app);
});

// Cảnh báo thiếu tiền

uiTest('từ chối cảnh báo: hộp đóng, nháp còn để sửa giá rồi chốt lại', async (app) => {
  await app.click('try');
  await app.type('800.000');
  await app.click('commit');
  await app.click('reject');
  equal(app.dialog('confirm').open, false);
  equal(app.state().trial.confirmation, null);
  checkB(app, 800_000);
  equal(app.storage.writes, 0);
  await app.click('commit');
  equal(app.dialog('confirm').open, true);
  await app.click('reject');
  await app.type('500.000');
  await app.click('commit');
  deepEqual(itemNames(app), ['Khoản muốn mua 500000']);
});

uiTest('close muộn: từ chối cảnh báo rồi chốt lại ngay, cảnh báo mới vẫn dùng được', async (app) => {
  await app.click('try');
  await app.type('800.000');
  await app.click('commit');
  await late(app, () => app.click('reject'), async () => {
    await app.type('1.200.000');
    await app.click('commit');
  }, 1);
  equal(app.dialog('confirm').open, true);
  equal(app.state().trial.confirmation !== null, true);
  has(app.$('[data-part="warning"]').textContent, 'Thiếu 200.000 đ chi phí');
  await app.click('accept');
  deepEqual(itemNames(app), ['Khoản muốn mua 1200000']);
  equal(app.storage.writes, 1);
});

uiTest('close muộn: cảnh báo của lượt A không giành tiêu điểm của lượt B', async (app) => {
  await late(app, () => app.commit('800.000'), async () => {
    await openB(app);
    app.$('#trial-name').focus();
  }, 2);
  equal(document.activeElement, app.$('#trial-name'));
});

// So sánh

uiTest('close muộn: màn So sánh của lượt A không giành tiêu điểm của lượt B', async (app) => {
  await app.click('try');
  await app.type('100.000');
  await app.click('compare');
  await late(app, async () => { await app.click('back'); await app.click('cancel'); }, async () => {
    await openB(app);
    app.$('#trial-name').focus();
  }, 2);
  checkB(app);
  equal(document.activeElement, app.$('#trial-name'));
});

// Xóa và thanh toán

for (const [label, first] of [['hủy', 'remove-cancel'], ['xóa', 'remove-accept']]) {
  uiTest(`close muộn: ${label} khoản này rồi hỏi xóa khoản khác, vẫn xóa được đúng một lần`, async (app) => {
    await app.commit('100.000');
    await app.commit('200.000');
    app.$('[data-remove="item-1"]').click();
    await late(app, () => app.click(first), () => { app.$('[data-remove="item-2"]').click(); }, 1);
    equal(app.dialog('remove').open, true);
    has(app.dialog('remove').textContent, 'Khoản muốn mua 2: 200.000 đ');
    const { writes } = app.storage;
    const accept = app.$('[data-action="remove-accept"]');
    accept.click();
    accept.click();
    await tick();
    equal(app.dialog('remove').open, false);
    equal(app.storage.writes, writes + 1);
    deepEqual(itemNames(app), label === 'hủy' ? ['Khoản muốn mua 100000'] : []);
  });
}

for (const [label, first, balance, count] of [
  ['hủy', 'pay-cancel', '3.850.000 đ', 1], ['trả một phần', 'pay-accept', '3.700.000 đ', 2],
]) {
  uiTest(`close muộn: ${label} rồi mở lại thanh toán, bấm đúp vẫn ghi đúng một lần`, async (app) => {
    await app.commit('400.000');
    app.$('[data-pay="item-1"]').click();
    await app.fill('pay-amount', '150.000');
    await late(app, () => app.click(first), async () => {
      app.$('[data-pay="item-1"]').click();
      await app.fill('pay-amount', '150.000');
    }, 1);
    equal(app.dialog('pay').open, true);
    equal(app.$('#pay-amount').value, '150.000');
    const accept = app.$('[data-action="pay-accept"]');
    accept.click();
    accept.click();
    await tick();
    equal(app.main('balance'), balance);
    equal(app.state().plan.transactions.length, count);
  });
}

// Mục tiêu

uiTest('close muộn: chốt lộ trình A rồi mở lượt B, nháp B còn và chốt được', async (app) => {
  await late(app, () => app.commitGoal('cut-all'), async () => {
    await app.click('goal');
    await app.fill('goal-target', '18.000.000');
  }, 3);
  equal(app.dialog('goal').open, true);
  equal(app.state().goalDraft?.draft.texts.target, '18.000.000');
  equal(document.activeElement, app.$('#goal-name'));
  await app.click('simulate');
  await app.select('cut-dining');
  await app.click('goal-commit');
  equal(app.main('goal-target'), '18.000.000 đ');
  equal(app.storage.writes, 2);
});

for (const [label, close] of [
  ['Hủy', (app) => app.$('[data-action="goal-cancel"]').click()],
  ['đóng hộp như Escape', (app) => app.dialog('goal').close()],
]) {
  uiTest(`close muộn: ${label} mục tiêu A rồi mở lượt B; hủy B chỉ bỏ nháp B`, async (app) => {
    await app.click('overview-goal');
    await app.fill('goal-target', '99.000.000');
    await late(app, async () => { close(app); await tick(); }, async () => {
      await app.click('goal');
      equal(app.dialog('goal').open, true, 'lượt B đã mở');
    }, 1);
    equal(app.dialog('goal').open, true);
    equal(app.state().goalDraft?.draft.texts.target, '30.000.000');
    close(app);
    await tick();
    equal(app.state().goalDraft, null);
    equal(app.storage.writes, 0);
    equal(document.activeElement, app.$('[data-action="goal"]'));
  });
}

uiTest('close muộn: So sánh lộ trình đóng rồi mở lại vẫn chọn được lộ trình', async (app) => {
  await app.click('overview-goal');
  await app.click('simulate');
  await late(app, () => app.click('goal-back'), () => app.click('simulate'), 1);
  equal(app.dialog('goal-compare').open, true);
  await app.select('cut-all');
  await app.click('goal-commit');
  has(app.main('message'), 'Đã chốt và lưu lộ trình');
});
