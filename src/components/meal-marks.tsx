import {
  BadgeCheck,
  BicepsFlexed,
  Calculator,
  Droplets,
  Fish,
  Flame,
  Leaf,
  Trophy,
  Wallet,
  Wheat,
  WheatOff,
  Zap,
} from "lucide-react";
import type { Badge } from "@/lib/meal-visual";

const ICONS = {
  nutritious: Leaf,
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



const TONE: Record<string, string> = {
  nutritious: "border-[#4ade80]/50 bg-[#10281a] text-[#4ade80]",
  protein: "border-[#fe600d]/50 bg-[#33200f] text-[#fe600d]",
  lean: "border-[#ffb000]/50 bg-[#2e2410] text-[#ffb000]",
  omega: "border-[#2dd4bf]/50 bg-[#102824] text-[#2dd4bf]",
  fiber: "border-[#facc15]/50 bg-[#3a3010] text-[#facc15]",
  "low-carb": "border-[#a78bfa]/50 bg-[#2a2040] text-[#a78bfa]",
  "low-fat": "border-[#38bdf8]/50 bg-[#102830] text-[#38bdf8]",
  quick: "border-[#ffb000]/50 bg-[#3a2208] text-[#ffb000]",
  value: "border-[#ffb000]/50 bg-[#2e2410] text-[#ffb000]",
  published: "border-[#ffb000]/50 bg-[#2e2410] text-[#ffb000]",
  estimated: "border-[#3a2e24] bg-[#17120e] text-[#e9dccb]",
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
