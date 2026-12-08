import {
  BadgeCheck,
  BicepsFlexed,
  Calculator,
  Droplets,
  Fish,
  Flame,
  Trophy,
  Wallet,
  Wheat,
  WheatOff,
  Zap,
} from "lucide-react";
import type { Badge } from "@/lib/meal-visual";
import { mealSignature } from "@/lib/meal-visual";

const ICONS = {
  protein: BicepsFlexed,
  lean: Flame,
  omega: Fish,
  fiber: Wheat,
  "low-carb": WheatOff,
  "low-fat": Droplets,
  quick: Zap,
  value: Wallet,
  published: BadgeCheck,
  estimated: Calculator,
  pick: Trophy,
} as const;

const FILL: Record<string, string> = {
  turkey: "#c4a574",
  tuna: "#e2b340",
  "ribeye-sandwich": "#8c4a32",
  pepperoni: "#c0453a",
  vegetables: "#3d8f4a",
  salmon: "#e07a5f",
  "fried-seafood": "#d4a017",
  "egg-bacon": "#f2c14e",
  "chicken-parm": "#d98a3a",
  "italian-cold-cuts": "#a33b4a",
  "souvlaki-chicken": "#e8c07a",
  chicken: "#e6d3a3",
  steak: "#7a3b32",
  "beef-patty": "#6b3a2a",
  "packaged-shake": "#b6f23d",
  unspecified: "#929d95",
};

export function MealArt({ title }: { title: string }) {
  const sign = mealSignature(title);
  const fill = FILL[sign.protein] ?? "#929d95";
  const fried = sign.prep === "fried";
  return (
    <svg viewBox="0 0 160 96" className="h-24 w-full" role="img" aria-label={`Representative picture of ${title}`}>
      <rect width="160" height="96" rx="12" fill="#141a16" />
      <ellipse cx="80" cy="58" rx="58" ry="22" fill="#1c231e" />
      {sign.format === "pizza" ? (
        <circle cx="80" cy="52" r="28" fill="#e6c07b" stroke={fill} strokeWidth="8" />
      ) : sign.format === "wrap" || sign.format === "burrito" ? (
        <rect x="38" y="36" width="84" height="28" rx="14" fill="#e6d2a8" />
      ) : sign.format === "salad" ? (
        <ellipse cx="80" cy="54" rx="36" ry="16" fill="#3d8f4a" />
      ) : sign.format === "bowl" ? (
        <path d="M40 46h80l-8 22H48z" fill="#d7c4a3" />
      ) : (
        <>
          <rect x="46" y="40" width="68" height="10" rx="3" fill="#e4c99a" />
          <rect x="46" y="62" width="68" height="10" rx="3" fill="#e4c99a" />
        </>
      )}
      <ellipse cx="80" cy="54" rx={sign.format === "platter" ? 34 : 22} ry="8" fill={fill} stroke={fried ? "#f2c14e" : "none"} strokeWidth="3" />
      {sign.format === "hero" ? <rect x="28" y="48" width="104" height="12" rx="4" fill="#efd3a1" opacity="0.9" /> : null}
    </svg>
  );
}

const TONE: Record<string, string> = {
  protein: "border-[#b6f23d]/50 bg-[#243018] text-[#b6f23d]",
  lean: "border-[#32b768]/50 bg-[#14301f] text-[#32b768]",
  omega: "border-[#2dd4bf]/50 bg-[#102824] text-[#2dd4bf]",
  fiber: "border-[#facc15]/50 bg-[#3a3010] text-[#facc15]",
  "low-carb": "border-[#a78bfa]/50 bg-[#2a2040] text-[#a78bfa]",
  "low-fat": "border-[#38bdf8]/50 bg-[#102830] text-[#38bdf8]",
  quick: "border-[#ffb547]/50 bg-[#3a2208] text-[#ffb547]",
  value: "border-[#32b768]/50 bg-[#14301f] text-[#32b768]",
  published: "border-[#32b768]/50 bg-[#14301f] text-[#32b768]",
  estimated: "border-[#53685a] bg-[#1c231e] text-[#d7e5d1]",
  pick: "border-[#fb7185]/50 bg-[#3a1520] text-[#fb7185]",
};

export function MealBadges({ badges, limit }: { badges: Badge[]; limit?: number }) {
  const shown = typeof limit === "number" ? badges.slice(0, limit) : badges;
  if (!shown.length) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {shown.map((badge) => {
        const Icon = ICONS[badge.id as keyof typeof ICONS] ?? Flame;
        return (
          <li
            key={badge.id}
            title={badge.reason}
            className={"inline-flex min-h-8 items-center gap-1 rounded-full border px-2 text-xs font-semibold " + (TONE[badge.id] ?? TONE.estimated)}
          >
            <Icon size={14} strokeWidth={2} aria-hidden />
            {badge.label}
          </li>
        );
      })}
    </ul>
  );
}
