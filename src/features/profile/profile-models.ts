import type { AchievementDto, Simulator as SimulatorValue } from "@/contracts";
import { countries, simulatorLabel } from "@/domain/catalogs";

export function achievementProgress(
  achievement: Pick<AchievementDto, "progress" | "target">,
): number {
  if (achievement.target <= 0) return 0;
  return Math.min(
    100,
    Math.max(0, Math.round((achievement.progress / achievement.target) * 100)),
  );
}

export function countryName(countryCode: string): string {
  return (
    countries.find((country) => country.code === countryCode)?.name ??
    countryCode
  );
}

export function simulatorName(simulator: SimulatorValue): string {
  return simulatorLabel(simulator);
}
