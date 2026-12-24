/**
 * The one gate every meal passes on its way to a customer, new or saved (milestone "real meals",
 * 2026-12-11). Nothing stored is changed: saved menus are corrected as they are read.
 *
 * - The item must have a dish name (not a section heading, navigation or promotion), by the same
 *   rule research uses (`servableName`).
 * - Prices are not part of GSG any more: they are removed from what leaves the server.
 * - Nutrition: published values as printed; everything else is estimated again by the current
 *   estimator from the item's own name and description, with its range and confidence.
 */
import { withNutrition } from "./nutrition.ts";
import type { Order } from "./order.ts";
import { servableName } from "./research/engine/validate.ts";
import { tagOrders } from "./tags.ts";

export function withoutPrice(order: Order): Order {
  if (order.price == null && !order.priceStatus && !order.priceNote) return order;
  return { ...order, price: null, priceStatus: undefined, priceNote: undefined };
}

export function servedMeals(orders: Order[]): Order[] {
  return tagOrders(
    orders
      .filter((order) => servableName(order.title, order.nutritionStatus === "published"))
      .map((order) => withNutrition(withoutPrice(order))),
  );
}
