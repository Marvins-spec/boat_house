// Order Types
export type OrderStatus = "pending" | "cooking" | "ready" | "served";

export interface OrderItem {
  id: string;
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  category: MenuCategory;
}

export interface Order {
  id: string;
  customerName: string;
  items: OrderItem[];
  status: OrderStatus;
  chefName?: string;
  serverName?: string;
  createdAt: Date;
  updatedAt: Date;
  total: number;
}

// Menu Types
export type MenuCategory = "pizza" | "main-course" | "desserts" | "drinks";

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: MenuCategory;
  available: boolean;
  imageUrl?: string;
  recipe: RecipeIngredient[];
}

// Stock & Ingredient Types
export interface Ingredient {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  lowStockThreshold: number;
  costPerUnit: number;
}

export interface RecipeIngredient {
  ingredientId: string;
  quantity: number;
}

// Cart Types
export interface CartItem {
  menuItem: MenuItem;
  quantity: number;
}

// Stats Types
export interface SalesStats {
  totalOrders: number;
  totalRevenue: number;
  ordersByStatus: Record<OrderStatus, number>;
  topSellingItems: { name: string; quantity: number }[];
}
