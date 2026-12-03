import { el, setText } from './dom.js';

const compareLabels = (a, b) => a.localeCompare(b, 'vi');

function choiceGroup(label, field) {
  const selected = new Map();
  const summary = el('summary', {}, label);
  const list = el('div', { class: 'menu-choices' });

  function updateSummary() {
    setText(summary, selected.size ? `${label} (${selected.size})` : label);
  }

  return {
    node: el('details', { class: 'menu-choices-group', 'data-menu-choice': field }, summary, list),
    values: () => [...selected.keys()],
    render(choices) {
      // Khi đổi danh mục, giữ lựa chọn đang có để người dùng tự bỏ mục ngoài danh mục.
      const displayed = new Map([...selected, ...choices]);
      const ordered = [...displayed].sort(([, left], [, right]) => compareLabels(left, right));
      list.replaceChildren(...ordered.map(([value, label]) => {
        const available = choices.has(value);
        const input = el('input', { type: 'checkbox', value, checked: selected.has(value), onchange() {
          if (input.checked) selected.set(value, label);
          else {
            selected.delete(value);
            if (!available) { summary.focus(); input.parentElement.remove(); }
          }
          updateSummary();
        } });
        return el('label', {}, input, available ? label : `${label} (ngoài danh mục hiện tại)`);
      }));
    },
  };
}

export function createMenuPreferences() {
  const likedDishes = choiceGroup('Món thích', 'liked-dishes');
  const avoidedDishes = choiceGroup('Món cần tránh', 'avoided-dishes');
  const avoidedIngredients = choiceGroup('Nguyên liệu cần tránh', 'avoided-ingredients');
  let signature;

  return {
    node: el('fieldset', { class: 'choice stack' }, el('legend', {}, 'Sở thích ăn uống'),
      el('p', { class: 'muted' }, 'Ưu tiên món thích khi phù hợp. Món và nguyên liệu cần tránh sẽ được loại khỏi lựa chọn.'),
      likedDishes.node, avoidedDishes.node, avoidedIngredients.node),
    values: () => ({
      likes: { dishes: likedDishes.values() },
      avoid: { dishes: avoidedDishes.values(), ingredients: avoidedIngredients.values() },
    }),
    render(catalog) {
      const next = catalog.map(({ id }) => id).join(',');
      if (signature === next) return;
      signature = next;
      const dishes = new Map(catalog.map(({ id, name }) => [id, name]));
      const ingredients = new Map(catalog.flatMap((dish) => dish.ingredients.map((name) => [name, name])));
      likedDishes.render(dishes);
      avoidedDishes.render(dishes);
      avoidedIngredients.render(ingredients);
    },
  };
}
