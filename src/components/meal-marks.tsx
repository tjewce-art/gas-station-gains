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
  // Theme colours, one job each (DEC-078).
  nutritious: "border-fiber/40 bg-fiber/10 text-fiber",
  protein: "border-protein/40 bg-protein/10 text-protein",
  lean: "border-accent/40 bg-accent-soft text-accent",
  omega: "border-fat/40 bg-fat/10 text-fat",
  fiber: "border-fiber/40 bg-fiber/10 text-fiber",
  "low-carb": "border-accent/40 bg-accent-soft text-accent",
  "low-fat": "border-accent/40 bg-accent-soft text-accent",
  quick: "border-accent/40 bg-accent-soft text-accent",
  value: "border-yellow/60 bg-yellow-soft text-yellow-ink",
  published: "border-accent bg-accent text-accent-ink",
  estimated: "border-line bg-surface-2 text-muted",
  pick: "border-red/40 bg-red-soft text-red",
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
