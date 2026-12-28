import {
  Bus,
  Coins,
  GraduationCap,
  Hospital,
  Landmark,
  Moon,
  Phone,
  Shield,
  Sparkles,
  Trees,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export interface CategoryIconEntry {
  Icon: LucideIcon;
  className: string;
}

const DEFAULT_ICON_CLASS = "w-4 h-4 text-[#064239] dark:text-emerald-400";

export const CATEGORY_ICON_MAP: Record<string, CategoryIconEntry> = {
  "damascus-governorate": {
    Icon: Landmark,
    className: "w-4 h-4 text-[#064239] dark:text-emerald-400",
  },
  government: {
    Icon: Landmark,
    className: "w-4 h-4 text-[#064239] dark:text-emerald-400",
  },
  "public-facilities": {
    Icon: Trees,
    className: "w-4 h-4 text-[#3a6962]",
  },
  communications: {
    Icon: Phone,
    className: "w-4 h-4 text-[#457b9d]",
  },
  healthcare: {
    Icon: Hospital,
    className: "w-4 h-4 text-[#e63946]",
  },
  education: {
    Icon: GraduationCap,
    className: "w-4 h-4 text-[#1d3557]",
  },
  religious: {
    Icon: Moon,
    className: "w-4 h-4 text-[#0d9488]",
  },
  tourism: {
    Icon: Sparkles,
    className: "w-4 h-4 text-[#c8a76a]",
  },
  "public-services": {
    Icon: Wrench,
    className: "w-4 h-4 text-[#457b9d]",
  },
  security: {
    Icon: Shield,
    className: "w-4 h-4 text-[#04352e] dark:text-emerald-400",
  },
  economy: {
    Icon: Coins,
    className: "w-4 h-4 text-[#2d6a4f]",
  },
  transportation: {
    Icon: Bus,
    className: "w-4 h-4 text-[#3a6962]",
  },
  culture: {
    Icon: Landmark,
    className: "w-4 h-4 text-[#c8a76a]",
  },
};

const ICON_NAME_MAP: Record<string, LucideIcon> = {
  landmark: Landmark,
  trees: Trees,
  phone: Phone,
  hospital: Hospital,
  "graduation-cap": GraduationCap,
  moon: Moon,
  sparkles: Sparkles,
  wrench: Wrench,
  shield: Shield,
  coins: Coins,
  bus: Bus,
};

export function getCategoryIconEntry(
  slug?: string | null,
  iconName?: string | null,
): CategoryIconEntry | undefined {
  if (slug && Object.prototype.hasOwnProperty.call(CATEGORY_ICON_MAP, slug)) {
    return CATEGORY_ICON_MAP[slug];
  }

  if (
    iconName &&
    Object.prototype.hasOwnProperty.call(ICON_NAME_MAP, iconName)
  ) {
    return {
      Icon: ICON_NAME_MAP[iconName],
      className: DEFAULT_ICON_CLASS,
    };
  }

  return undefined;
}