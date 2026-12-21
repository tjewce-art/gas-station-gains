import type { Order } from "./order.ts";

/** True when at least one item has published or estimated nutrition (DEC-067). */
export function hasNutrition(orders: { nutritionStatus?: Order["nutritionStatus"] }[]) {
  return orders.some((o) => o.nutritionStatus === "published" || o.nutritionStatus === "estimated");
}
