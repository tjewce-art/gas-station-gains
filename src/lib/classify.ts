const SIDE = /^(white rice|brown rice|steamed rice|plain rice|fried rice|lo mein|chow mein|french fries|egg roll|spring roll|wonton soup|hot and sour soup|miso soup|side salad|steamed broccoli|fortune cookie)$/i;
const DRINK = /\b(soda|coke|sprite|pepsi|lemonade|iced tea|coffee|latte|beer|wine|milk|fountain drink|bottle of water)\b/i;
const SWEET = /\b(cookie|brownie|cheesecake|ice cream|dessert|pudding)\b/i;
const EXTRA = /^(extra |side of |add )|\b(duck sauce|soy sauce|hot sauce|dressing|gravy|ketchup)\b/i;

export function isPrimaryMeal(title: string): boolean {
  const name = title.trim().toLowerCase();
  if (!name || name.length < 3) return false;
  if (SIDE.test(name)) return false;
  if (DRINK.test(name) && !/chicken|burger|sandwich/.test(name)) return false;
  if (SWEET.test(name)) return false;
  if (EXTRA.test(name) && !/chicken|beef|pork|shrimp|sandwich|plate|entree|entrée/.test(name)) return false;
  if (/egg roll|spring roll|wonton soup|hot and sour soup/.test(name) && !/combo|platter|dinner/.test(name)) return false;
  return /chicken|beef|pork|shrimp|fish|salmon|tuna|turkey|steak|burger|tofu|lamb|duck|gyro|pastrami|brisket|rib|sandwich|hero|sub|wrap|bowl|plate|platter|entree|entrée|combo|dinner|special|pad thai|burrito|taco|pizza|salad|nugget|wings/.test(
    name,
  );
}
