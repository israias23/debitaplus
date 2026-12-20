import type { Debt, Payment, AchievementCode } from '../../shared/finance';

export interface Reward {
  xp: number;
  achievements: { code: AchievementCode; title: string; icon: string }[];
  levelUp: { index: number; name: string } | null;
}
export interface UserInfo {
  name: string;
  email: string;
  incomeCents: number;
  xp: number;
  level: { index: number; name: string; xp: number; progress: number; toNext: number };
  streak: number;
  bestStreak: number;
  cpfLinked: boolean;
  cpfLast2: string | null;
  passkeys: number;
  createdAt: number;
}
export interface Bootstrap {
  user: UserInfo;
  debts: Debt[];
  payments: Payment[];
  achievements: { code: AchievementCode; unlocked_at: number }[];
  scoreHistory: { score: number; fetched_at: number; provider: string }[];
}
export interface ScoreState {
  provider: string;
  configured: boolean;
  linked: boolean;
  cpfLast2: string | null;
  current: { score: number; fetched_at: number } | null;
  history: { score: number; fetched_at: number }[];
  nextRefreshAt: number | null;
  reward?: Reward | null;
}
export interface Unlock {
  token: string;
  expiresAt: number;
}
