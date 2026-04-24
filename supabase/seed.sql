-- Optional seed: mirrors services/mockData.ts for ingredients and recipes.
-- Run after migrations.

insert into public.ingredients (id, name, quantity, unit) values
  ('ing-1', 'Flour', 50, 'kg'),
  ('ing-2', 'Mozzarella Cheese', 30, 'kg'),
  ('ing-3', 'Tomato Sauce', 40, 'L'),
  ('ing-4', 'Olive Oil', 20, 'L'),
  ('ing-5', 'Fresh Basil', 100, 'bunches'),
  ('ing-6', 'Salmon Fillet', 25, 'kg'),
  ('ing-7', 'Lobster', 15, 'kg'),
  ('ing-8', 'Pasta', 35, 'kg'),
  ('ing-9', 'Heavy Cream', 25, 'L'),
  ('ing-10', 'White Wine', 20, 'bottles'),
  ('ing-11', 'Chocolate', 15, 'kg'),
  ('ing-12', 'Vanilla Ice Cream', 20, 'L'),
  ('ing-13', 'Coffee Beans', 10, 'kg'),
  ('ing-14', 'Lemon', 50, 'pcs'),
  ('ing-15', 'Sugar', 30, 'kg')
on conflict (id) do update set
  name = excluded.name,
  quantity = excluded.quantity,
  unit = excluded.unit;

insert into public.recipes (menu_item_id, ingredient_id, amount) values
  ('menu-1', 'ing-1', 0.3),
  ('menu-1', 'ing-2', 0.2),
  ('menu-1', 'ing-3', 0.15),
  ('menu-1', 'ing-5', 1),
  ('menu-2', 'ing-1', 0.3),
  ('menu-2', 'ing-2', 0.25),
  ('menu-2', 'ing-7', 0.15),
  ('menu-2', 'ing-4', 0.05),
  ('menu-3', 'ing-1', 0.3),
  ('menu-3', 'ing-2', 0.4),
  ('menu-3', 'ing-4', 0.03),
  ('menu-4', 'ing-6', 0.25),
  ('menu-4', 'ing-14', 2),
  ('menu-4', 'ing-4', 0.05),
  ('menu-5', 'ing-7', 0.2),
  ('menu-5', 'ing-8', 0.15),
  ('menu-5', 'ing-9', 0.1),
  ('menu-5', 'ing-10', 0.1),
  ('menu-6', 'ing-9', 0.15),
  ('menu-6', 'ing-10', 0.15),
  ('menu-6', 'ing-6', 0.1),
  ('menu-7', 'ing-11', 0.1),
  ('menu-7', 'ing-1', 0.05),
  ('menu-7', 'ing-15', 0.05),
  ('menu-8', 'ing-13', 0.02),
  ('menu-8', 'ing-9', 0.1),
  ('menu-8', 'ing-11', 0.05),
  ('menu-9', 'ing-12', 0.1),
  ('menu-9', 'ing-13', 0.01),
  ('menu-10', 'ing-14', 3),
  ('menu-10', 'ing-15', 0.05),
  ('menu-11', 'ing-13', 0.02),
  ('menu-12', 'ing-10', 0.15)
on conflict (menu_item_id, ingredient_id) do update
  set amount = excluded.amount;
