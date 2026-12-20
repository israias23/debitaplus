import type { Env } from '../env';
import { ACHIEVEMENTS, levelOf, type AchievementCode } from '../../../shared/finance';

export interface Reward {
  xp: number;
  achievements: { code: AchievementCode; title: string; icon: string }[];
  levelUp: { index: number; name: string } | null;
}

/** Concede XP e conquistas de forma idempotente e retorna o que mudou (para animar no app). */
export async function reward(env: Env, userId: string, xp: number, codes: AchievementCode[] = []): Promise<Reward> {
  const before = await env.DB.prepare('SELECT xp FROM users WHERE id = ?').bind(userId).first<{ xp: number }>();
  const unlocked: Reward['achievements'] = [];
  for (const code of codes) {
    const r = await env.DB.prepare('INSERT OR IGNORE INTO achievements (user_id, code, unlocked_at) VALUES (?, ?, ?)')
      .bind(userId, code, Date.now())
      .run();
    if (r.meta.changes > 0) unlocked.push({ code, title: ACHIEVEMENTS[code].title, icon: ACHIEVEMENTS[code].icon });
  }
  const gained = xp + unlocked.length * 15;
  if (gained > 0) await env.DB.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').bind(gained, userId).run();
  const oldLevel = levelOf(before?.xp ?? 0);
  const newLevel = levelOf((before?.xp ?? 0) + gained);
  return {
    xp: gained,
    achievements: unlocked,
    levelUp: newLevel.index > oldLevel.index ? { index: newLevel.index, name: newLevel.name } : null,
  };
}
