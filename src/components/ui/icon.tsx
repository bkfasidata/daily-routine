import {
  Apple, Award, Bike, BookOpen, Brain, Briefcase, CalendarCheck, Check, Code, Coffee, Crown, Droplets, Dumbbell, Flame, Flower2,
  Footprints, GlassWater, GraduationCap, HeartPulse, Languages, Laptop, ListChecks, Medal, Moon, Music, Pen, Repeat, Rocket, Smile,
  Sparkles, Star, Sunrise, Timer, Trophy, User, Wallet, type LucideIcon,
} from "lucide-react";

export const ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles, sunrise: Sunrise, "book-open": BookOpen, languages: Languages, dumbbell: Dumbbell, flower: Flower2,
  "glass-water": GlassWater, code: Code, "list-checks": ListChecks, check: Check, rocket: Rocket, flame: Flame, crown: Crown,
  repeat: Repeat, "calendar-check": CalendarCheck, star: Star, medal: Medal, trophy: Trophy, timer: Timer, user: User,
  briefcase: Briefcase, "graduation-cap": GraduationCap, "heart-pulse": HeartPulse, music: Music, bike: Bike, apple: Apple,
  moon: Moon, pen: Pen, coffee: Coffee, brain: Brain, footprints: Footprints, droplets: Droplets, laptop: Laptop, wallet: Wallet,
  smile: Smile, award: Award,
};
export const HABIT_ICON_CHOICES = [
  "sparkles", "sunrise", "book-open", "languages", "dumbbell", "flower", "glass-water", "code", "list-checks", "bike", "footprints",
  "apple", "moon", "pen", "coffee", "brain", "music", "laptop", "wallet", "smile", "heart-pulse", "droplets",
];
export const COLOR_CHOICES = ["#6366f1", "#8b5cf6", "#ec4899", "#ef4444", "#f97316", "#f59e0b", "#84cc16", "#10b981", "#14b8a6", "#06b6d4", "#3b82f6", "#64748b"];

export function DynIcon({ name, className, style }: { name: string | null | undefined; className?: string; style?: React.CSSProperties }) {
  const I = (name && ICONS[name]) || Sparkles;
  return <I className={className} style={style} />;
}
