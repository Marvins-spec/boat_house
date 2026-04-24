import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabaseClient";
import { mockIngredients, mockMenuItems } from "@/services/mockData";
import { v4 as uuidv4 } from "uuid";
import { SupabaseNotConfiguredError } from "@/services/posErrors";
import { Ingredient, MenuItem, RecipeIngredient } from "@/types";

const metaById = new Map(
  mockIngredients.map((i) => [i.id, { lowStockThreshold: i.lowStockThreshold, costPerUnit: i.costPerUnit }])
);

function getSupabaseOrThrow() {
  const c = getSupabaseBrowserClient();
  if (!c) throw new SupabaseNotConfiguredError();
  return c;
}

type IngredientRow = { id: string; name: string; quantity: string | number; unit: string };

function mergeDbIngredient(row: IngredientRow): Ingredient {
  const n = Number(row.quantity);
  const meta = metaById.get(row.id);
  return {
    id: row.id,
    name: row.name,
    quantity: n,
    unit: row.unit,
    lowStockThreshold: meta?.lowStockThreshold ?? 0,
    costPerUnit: meta?.costPerUnit ?? 0,
  };
}

/**
 * Fetches all ingredient rows and merges with local pricing / threshold metadata from mockData when ids match.
 */
export async function fetchIngredientsFromDb(): Promise<Ingredient[]> {
  const supabase = getSupabaseOrThrow();
  const { data, error } = await supabase
    .from("ingredients")
    .select("id, name, quantity, unit")
    .order("name");
  if (error) throw error;
  if (!data?.length) return [];
  return (data as IngredientRow[]).map(mergeDbIngredient);
}

/**
 * Uses local mock stock when Supabase env is missing; otherwise loads from the database.
 */
export async function fetchIngredients(): Promise<Ingredient[]> {
  if (!isSupabaseConfigured()) {
    return mockIngredients.map((i) => ({ ...i }));
  }
  return fetchIngredientsFromDb();
}

/**
 * All recipe rows, grouped by menu id (from Supabase or empty).
 */
export async function fetchRecipeMapFromDb(): Promise<Record<string, RecipeIngredient[]>> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};
  const { data, error } = await supabase
    .from("recipes")
    .select("menu_item_id, ingredient_id, amount");
  if (error || !data) return {};
  const m: Record<string, RecipeIngredient[]> = {};
  for (const r of data) {
    const mid = r.menu_item_id as string;
    if (!m[mid]) m[mid] = [];
    m[mid].push({
      ingredientId: r.ingredient_id as string,
      quantity: Number(r.amount),
    });
  }
  return m;
}

/**
 * Merges menu metadata from the app with recipes loaded from the database (when present).
 */
export function mergeMenuWithRecipes(
  base: MenuItem[],
  recipeByMenuId: Record<string, RecipeIngredient[]>
): MenuItem[] {
  return base.map((item) => ({
    ...item,
    recipe: recipeByMenuId[item.id]?.length ? recipeByMenuId[item.id]! : item.recipe,
  }));
}

/**
 * For one unit of a dish: can we make it with current stock?
 */
function canMakeOneWithRecipe(
  recipe: RecipeIngredient[],
  ingredients: Ingredient[]
): boolean {
  if (recipe.length === 0) return false;
  for (const r of recipe) {
    const ing = ingredients.find((i) => i.id === r.ingredientId);
    if (!ing || ing.quantity < r.quantity) return false;
  }
  return true;
}

/**
 * `canMakeMenu` — use current ingredient list (e.g. from the store) for fast checks in the UI.
 */
export function canMakeMenuWithStock(menuItem: MenuItem, ingredients: Ingredient[]): boolean {
  return canMakeOneWithRecipe(menuItem.recipe, ingredients);
}

/**
 * `canMakeMenu` — same rule as the cashier check; hits the database if no local ingredients are passed.
 */
export async function canMakeMenu(
  menuItemId: string,
  ingredientsList?: Ingredient[]
): Promise<boolean> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    const m = mockMenuItems.find((x) => x.id === menuItemId);
    if (!m) return false;
    return canMakeOneWithRecipe(m.recipe, ingredientsList ?? mockIngredients);
  }
  const ingredients = ingredientsList ?? (await fetchIngredientsFromDb());
  const menuItem = mockMenuItems.find((x) => x.id === menuItemId);
  if (!menuItem) return false;
  const { data, error } = await supabase
    .from("recipes")
    .select("ingredient_id, amount")
    .eq("menu_item_id", menuItemId);
  if (error) throw error;
  const recipe: RecipeIngredient[] = (data ?? []).map((r) => ({
    ingredientId: r.ingredient_id as string,
    quantity: Number(r.amount),
  }));
  if (recipe.length) {
    return canMakeOneWithRecipe(recipe, ingredients);
  }
  return canMakeOneWithRecipe(menuItem.recipe, ingredients);
}

/**
 * `canProcessOrder` — server-side check via RPC (same rules as the deduct step, read-only in SQL).
 */
export async function canProcessOrder(orderId: string): Promise<boolean> {
  if (!isSupabaseConfigured()) {
    return true;
  }
  const supabase = getSupabaseOrThrow();
  const { data, error } = await supabase.rpc("check_order_sufficient_stock", {
    p_order_id: orderId,
  });
  if (error) {
    if (error.message.toLowerCase().includes("p0001") || error.message.toLowerCase().includes("insufficient")) {
      return false;
    }
    throw error;
  }
  return data === true;
}

/**
 * Deducts stock for a single order (atomic in Postgres). Prefer `orderService.updateOrderStatus` → `ready`
 * for the normal kitchen flow, which uses `ready_order_with_stock` to keep status and stock in one transaction.
 */
export async function processOrderStock(orderId: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    return;
  }
  const supabase = getSupabaseOrThrow();
  const { error } = await supabase.rpc("process_order_stock", { p_order_id: orderId });
  if (error) throw error;
}

/**
 * Recomputes `available` on menu items for one category / full list.
 */
export function markMenuAvailability(menuItems: MenuItem[], ingredients: Ingredient[]): MenuItem[] {
  return menuItems.map((m) => ({
    ...m,
    available: canMakeOneWithRecipe(m.recipe, ingredients),
  }));
}

export const stockService = {
  fetchIngredients,
  fetchIngredientsFromDb,
  fetchRecipeMapFromDb,
  mergeMenuWithRecipes,
  canMakeMenu,
  canMakeMenuWithStock,
  canProcessOrder,
  processOrderStock,
  markMenuAvailability,
  canMakeOneWithRecipe,

  getLowStockIngredients(ingredients: Ingredient[]): Ingredient[] {
    return ingredients.filter((ing) => ing.quantity <= ing.lowStockThreshold);
  },

  calculateMenuAvailability(menuItem: MenuItem, ingredients: Ingredient[]): number {
    if (menuItem.recipe.length === 0) return 0;
    let minServings = Infinity;
    for (const recipeIng of menuItem.recipe) {
      const ingredient = ingredients.find((i) => i.id === recipeIng.ingredientId);
      if (!ingredient) return 0;
      const possibleServings = Math.floor(ingredient.quantity / recipeIng.quantity);
      minServings = Math.min(minServings, possibleServings);
    }
    return minServings === Infinity ? 0 : minServings;
  },

  calculateCost(
    menuItem: MenuItem,
    ingredients: Ingredient[],
    quantity: number
  ): { totalCost: number; missingIngredients: { name: string; needed: number; available: number }[] } {
    let totalCost = 0;
    const missingIngredients: { name: string; needed: number; available: number }[] = [];
    for (const recipeIng of menuItem.recipe) {
      const ingredient = ingredients.find((i) => i.id === recipeIng.ingredientId);
      if (!ingredient) continue;
      const needed = recipeIng.quantity * quantity;
      totalCost += needed * ingredient.costPerUnit;
      if (needed > ingredient.quantity) {
        missingIngredients.push({
          name: ingredient.name,
          needed: needed,
          available: ingredient.quantity,
        });
      }
    }
    return { totalCost, missingIngredients };
  },

  async updateIngredient(
    ingredients: Ingredient[],
    ingredientId: string,
    updates: Partial<Ingredient>
  ): Promise<Ingredient[]> {
    if (!isSupabaseConfigured()) {
      return ingredients.map((ing) =>
        ing.id === ingredientId ? { ...ing, ...updates } : ing
      );
    }
    const supabase = getSupabaseOrThrow();
    const { name, quantity, unit } = updates;
    const patch: Record<string, string | number> = {};
    if (name !== undefined) patch.name = name;
    if (quantity !== undefined) patch.quantity = quantity;
    if (unit !== undefined) patch.unit = unit;
    if (Object.keys(patch).length) {
      const { error } = await supabase.from("ingredients").update(patch).eq("id", ingredientId);
      if (error) throw error;
    }
    return fetchIngredientsFromDb();
  },

  async addIngredient(
    ingredients: Ingredient[],
    ingredient: Omit<Ingredient, "id">
  ): Promise<Ingredient[]> {
    if (!isSupabaseConfigured()) {
      const newIngredient: Ingredient = {
        ...ingredient,
        id: `ing-${uuidv4()}`,
      };
      return [...ingredients, newIngredient];
    }
    const supabase = getSupabaseOrThrow();
    const id = `ing-${uuidv4()}`;
    const { error } = await supabase.from("ingredients").insert({
      id,
      name: ingredient.name,
      quantity: ingredient.quantity,
      unit: ingredient.unit,
    });
    if (error) throw error;
    metaById.set(id, { lowStockThreshold: ingredient.lowStockThreshold, costPerUnit: ingredient.costPerUnit });
    return fetchIngredientsFromDb();
  },

  async deleteIngredient(ingredients: Ingredient[], ingredientId: string): Promise<Ingredient[]> {
    if (!isSupabaseConfigured()) {
      return ingredients.filter((i) => i.id !== ingredientId);
    }
    const supabase = getSupabaseOrThrow();
    const { error } = await supabase.from("ingredients").delete().eq("id", ingredientId);
    if (error) throw error;
    return fetchIngredientsFromDb();
  },
};
