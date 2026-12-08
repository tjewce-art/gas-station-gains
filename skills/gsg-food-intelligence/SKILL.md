# GSG nationwide food intelligence

The live app runs this. A skill file does not research restaurants by itself.

1. Identify the business from the map result: name, address, coordinates.
2. If it is a known chain, use the published nutrition database.
3. Otherwise read the business website and any menu page found for that same business.
4. Keep every distinct food item found, up to 15 recommendations. Do not stop at the first item.
5. If no menu is recovered, classify cuisine from the name and public category. Jamaican, Greek, deli, diner, grill, barbecue, and the other built-in cuisines get suggested orders.
6. Label those suggestions "confirm availability." Never call them the restaurant's menu.
7. If the cuisine is unknown, return no meals. Do not invent a generic sandwich.
8. Run every non-published meal through the nutrition calculator.
9. Attach a representative photo only when the meal matches one in the photo library. Otherwise leave the card text-only.
10. Do not put a stop with no food service in the primary list.
