import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, CheckCircle2, Trophy } from "lucide-react";
import { httpClient as api } from "@/shared/api/httpClient";
import { message } from "@/shared/api/forms";

type Challenge = {
  uuid: string;
  slug: string;
  title: string;
  description: string;
  period_type: string;
  initial_capital: string;
  currency: string;
  min_decided_bets: number;
  participants_count: number;
  joined: boolean;
  non_monetary_notice: string;
};

type LeaderboardEntry = {
  rank: number;
  user_uuid: string;
  display_name: string;
  decided_bets: number;
  qualified: boolean;
  roi_pct: string;
  yield_pct: string;
  max_drawdown_pct: string;
};

type GamificationProfile = {
  xp: number;
  level: number;
  next_level_xp: number;
  badges: { slug: string; name: string; description: string; xp_reward: number; unlocked: boolean }[];
  learning_objectives: { slug: string; title: string; description: string; xp_reward: number; completed: boolean }[];
};

export function ChallengesPanel() {
  const qc = useQueryClient();
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const challenges = useQuery({
    queryKey: ["challenges"],
    queryFn: async () => (await api.get("/challenges")).data.data as Challenge[],
  });

  const gamification = useQuery({
    queryKey: ["gamification-profile"],
    queryFn: async () => (await api.get("/gamification/profile")).data.data as GamificationProfile,
  });

  const leaderboard = useQuery({
    queryKey: ["challenge-leaderboard", selectedUuid],
    enabled: !!selectedUuid,
    queryFn: async () =>
      (await api.get(`/challenges/${selectedUuid}/leaderboard`)).data.data as {
        challenge: { title: string; min_decided_bets: number };
        entries: LeaderboardEntry[];
      },
  });

  async function joinChallenge(uuid: string) {
    setNotice("");
    try {
      await api.post(`/challenges/${uuid}/join`);
      setSelectedUuid(uuid);
      setNotice("Inscription confirmée ! Un portefeuille virtuel standardisé a été créé.");
      await qc.invalidateQueries({ queryKey: ["challenges"] });
      await qc.invalidateQueries({ queryKey: ["gamification-profile"] });
      await qc.invalidateQueries({ queryKey: ["notifications"] });
      await qc.invalidateQueries({ queryKey: ["lab"] });
    } catch (e) {
      setNotice(message(e));
    }
  }

  async function completeObjective(slug: string) {
    setNotice("");
    try {
      await api.post(`/gamification/objectives/${slug}/complete`);
      setNotice("Objectif d'apprentissage validé !");
      await qc.invalidateQueries({ queryKey: ["gamification-profile"] });
    } catch (e) {
      setNotice(message(e));
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Trophy className="h-5 w-5 text-emerald-400" />
            Challenges communautaires & Progression
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Challenges 100 % virtuels à capital identique — aucune récompense monétaire.
          </p>
        </div>
        {gamification.data && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs">
            <span className="font-bold text-emerald-300">Niveau {gamification.data.level}</span> ·{" "}
            <span className="font-mono">{gamification.data.xp} / {gamification.data.next_level_xp} XP</span>
          </div>
        )}
      </div>

      {notice && <p role="status" className="text-xs text-emerald-300">{notice}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {challenges.data?.map((c) => (
          <article key={c.uuid} className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-xs font-semibold text-cyan-300 uppercase">
                {c.period_type}
              </span>
              <span className="text-xs text-slate-400">{c.participants_count} participant(s)</span>
            </div>
            <h3 className="font-bold">{c.title}</h3>
            <p className="text-xs text-slate-400">{c.description}</p>
            <div className="text-xs font-mono text-slate-300">
              Capital standard : {c.initial_capital} {c.currency} · Min. {c.min_decided_bets} paris
            </div>
            <div className="flex gap-2 pt-2">
              {!c.joined ? (
                <button type="button" className="primary" onClick={() => void joinChallenge(c.uuid)}>
                  Rejoindre
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> Inscrit
                </span>
              )}
              <button type="button" onClick={() => setSelectedUuid(c.uuid)}>
                Voir le classement
              </button>
            </div>
          </article>
        ))}
      </div>

      {leaderboard.data && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <h3 className="font-semibold">Classement — {leaderboard.data.challenge.title}</h3>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Participant</th>
                <th className="py-2 pr-3">Paris</th>
                <th className="py-2 pr-3">Yield</th>
                <th className="py-2 pr-3">ROI</th>
                <th className="py-2">Statut</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.data.entries.map((row) => (
                <tr key={row.user_uuid} className="border-b border-slate-800/60">
                  <td className="py-2 pr-3 font-mono">{row.rank}</td>
                  <td className="py-2 pr-3 font-semibold">{row.display_name}</td>
                  <td className="py-2 pr-3 font-mono">{row.decided_bets}</td>
                  <td className="py-2 pr-3 font-mono text-cyan-300">{row.yield_pct} %</td>
                  <td className="py-2 pr-3 font-mono">{row.roi_pct} %</td>
                  <td className="py-2">{row.qualified ? "Qualifié" : "En cours"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {gamification.data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h3 className="font-semibold flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-400" /> Badges
            </h3>
            <div className="space-y-2">
              {gamification.data.badges.map((b) => (
                <div
                  key={b.slug}
                  className={`rounded-lg border p-3 text-xs ${
                    b.unlocked ? "border-emerald-500/40 bg-emerald-500/10" : "border-slate-800 opacity-60"
                  }`}
                >
                  <div className="font-semibold">
                    {b.name} (+{b.xp_reward} XP) {b.unlocked ? "✓" : ""}
                  </div>
                  <div className="text-slate-400">{b.description}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h3 className="font-semibold">Objectifs d’apprentissage</h3>
            <div className="space-y-2">
              {gamification.data.learning_objectives.map((o) => (
                <div key={o.slug} className="rounded-lg border border-slate-800 p-3 text-xs flex justify-between gap-3 items-center">
                  <div>
                    <div className="font-semibold">
                      {o.title} (+{o.xp_reward} XP)
                    </div>
                    <div className="text-slate-400">{o.description}</div>
                  </div>
                  {o.completed ? (
                    <span className="text-emerald-400 font-semibold shrink-0">Validé</span>
                  ) : (
                    <button type="button" onClick={() => void completeObjective(o.slug)}>
                      Valider
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
