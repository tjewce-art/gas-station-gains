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
