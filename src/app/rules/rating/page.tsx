import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Users, Timer, ShieldCheck, Flag, Equal, History, Crown, Percent, Gauge, Flame, Award, CalendarDays } from 'lucide-react';
import RatingPlayground from '@/components/rating/RatingPlayground';
import {
  DISPLAY_SCALE,
  START_RATING,
  TYPICAL_RATING,
  displayUncertainty,
} from '@/lib/domain/rating';
import {
  CONSERVATIVE_SIGMAS,
  DEFAULT_MU,
  DEFAULT_SIGMA,
  MAX_TABLE_WEIGHT,
  PERFORMANCE_NOISE,
  SIGMA_FLOOR,
  SKILL_DRIFT,
  TYPICAL_ESTABLISHED_SIGMA,
} from '@/lib/domain/ratingModel';
import { TIER_BADGE_CLASSES } from '@/lib/domain/ratingTier';
import { tierRanges, formatTierRange } from '@/lib/domain/ratingExplainer';
import {
  MIN_MATCHES_FOR_MATCH_WIN_PERCENT,
  MIN_ROUNDS_FOR_GAME_WIN_PERCENT,
} from '@/lib/domain/leaderboardQualification';

export const metadata: Metadata = {
  title: 'How Rating Works | Playing Cards',
  description:
    'A rating for card nights that learns from every round, weighs the whole table at once, and tells you how sure it is.',
};

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
        {eyebrow}
      </p>
      <h2 className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{title}</h2>
    </div>
  );
}

function IdeaCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
        {icon}
      </div>
      <h3 className="mt-3 font-semibold text-gray-900 dark:text-white">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{children}</p>
    </div>
  );
}

function FactRow({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300">
        {icon}
      </span>
      <div>
        <p className="font-semibold text-gray-900 dark:text-white">{title}</p>
        <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">{children}</p>
      </div>
    </li>
  );
}

export default function RatingExplainerPage() {
  const tiers = tierRanges();
  const typicalSpread = displayUncertainty(TYPICAL_ESTABLISHED_SIGMA);

  return (
    <article className="space-y-14">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 px-6 py-10 sm:px-10 text-white shadow-lg">
        <span aria-hidden className="pointer-events-none absolute -right-6 -top-10 select-none text-[11rem] leading-none opacity-10">
          ♠
        </span>
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-100">Rating</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold">One number for how well you play</h1>
        <p className="mt-3 max-w-xl text-blue-50/90 leading-relaxed">
          Your rating moves after every round, not only when a match ends. Each round is one ranking of
          everyone at the table, and the number comes with a ± that says how sure we are of it.
        </p>
      </header>

      <section className="space-y-5">
        <SectionHeading eyebrow="The short version" title="Three ideas" />
        <div className="grid gap-4 sm:grid-cols-3">
          <IdeaCard icon={<Users className="w-5 h-5" />} title="The whole table at once">
            A round is one finishing order. Everyone who scored that round is ranked together, so
            the round is judged against the whole field rather than as a string of one-on-one duels.
          </IdeaCard>
          <IdeaCard icon={<Timer className="w-5 h-5" />} title="Every round counts">
            Ratings move after each round, including rounds in matches that are still live. Finishing
            a match is no longer what makes your rating move.
          </IdeaCard>
          <IdeaCard icon={<ShieldCheck className="w-5 h-5" />} title="Cautious, with a ±">
            The number you see is a cautious estimate, so one lucky streak cannot shoot you to the top.
            The ± shows how unsure we are, and it shrinks the more you play.
          </IdeaCard>
        </div>
      </section>

      <section className="space-y-5">
        <SectionHeading eyebrow="Newcomers and regulars" title="How fast it moves" />
        <p className="text-gray-600 dark:text-gray-400 leading-relaxed">
          The model keeps a best guess of your strength and how unsure it is about that guess. A new
          player&apos;s guess is wide, so early rounds move it a lot. After many rounds the guess settles
          and each round nudges it less. Players who keep returning to the table always keep a little
          room to change, so the rating can still follow a real improvement.
        </p>
        <p className="text-gray-600 dark:text-gray-400 leading-relaxed">
          Everyone starts at about <strong className="text-gray-900 dark:text-white">{START_RATING}</strong>,
          because a new player is still uncertain. A typical player with a settled record sits near{' '}
          <strong className="text-gray-900 dark:text-white">{TYPICAL_RATING}</strong>, and the number climbs
          as the uncertainty shrinks and the strength estimate rises.
        </p>
      </section>

      <section className="space-y-5">
        <SectionHeading eyebrow="The number and the ±" title="What you see on your profile" />
        <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 space-y-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          <p>
            The rating is a cautious read of your strength: your best estimate minus {CONSERVATIVE_SIGMAS}{' '}
            times the uncertainty. Every point of that cautious estimate is worth{' '}
            <strong className="text-gray-900 dark:text-white">{DISPLAY_SCALE}</strong> rating points, and{' '}
            {TYPICAL_RATING} is a typical settled player.
          </p>
          <p>
            The ± is the uncertainty on the same scale. A typical settled player with a ± of{' '}
            <strong className="text-gray-900 dark:text-white">{typicalSpread}</strong> is somewhere near their
            number, and the ± falls as they play more rounds. Two players with the same number but
            different ± are not equally proven.
          </p>
          <p>
            The leaderboard sorts by this cautious number, so a short hot streak climbs slowly. Your peak is
            the highest the number has ever been.
          </p>
        </div>
      </section>

      <section className="space-y-5">
        <SectionHeading eyebrow="Each round" title="How the round is scored" />
        <ul className="space-y-4">
          <FactRow icon={<Gauge className="w-4 h-4" />} title="Finishing order decides it">
            In each round the scores put everyone in order. Higher or lower wins depending on the game.
            Ties share a place. Beating more players counts for more, because at equal skill a win over a
            bigger field is less likely to be luck, so a round&apos;s weight grows with the table size, up to{' '}
            {MAX_TABLE_WEIGHT}x at {2 ** MAX_TABLE_WEIGHT} or more players.
          </FactRow>
          <FactRow icon={<Equal className="w-4 h-4" />} title="Ties share the result">
            Players who share a place are treated as equals for that round. Equal players who tie move the
            same amount.
          </FactRow>
          <FactRow icon={<Flag className="w-4 h-4" />} title="Dropping out ranks last">
            A player who leaves a match (DNF) is placed below everyone still in that round. They are not in
            the rounds after they left.
          </FactRow>
          <FactRow icon={<Users className="w-4 h-4" />} title="Rounds need two players">
            A round with only one scored player teaches us nothing and is skipped.
          </FactRow>
        </ul>
      </section>

      <section className="space-y-5">
        <SectionHeading eyebrow="Try it" title="Watch a round move the table" />
        <RatingPlayground />
      </section>

      <section className="space-y-5">
        <SectionHeading eyebrow="The fine print" title="What counts" />
        <ul className="space-y-4">
          <FactRow icon={<Timer className="w-4 h-4" />} title="Live matches count">
            Each finished round changes ratings straight away, even before the match ends.
          </FactRow>
          <FactRow icon={<History className="w-4 h-4" />} title="Always rebuilt from history">
            Ratings are replayed from every round in the order they were played, so correcting a round&apos;s
            scores afterwards fixes everyone&apos;s rating too.
          </FactRow>
          <FactRow icon={<Crown className="w-4 h-4" />} title="Each game has its own ladder">
            Rounds of different games are rated separately. Least Count is the headline rating.
          </FactRow>
        </ul>
      </section>

      <section className="space-y-5">
        <SectionHeading eyebrow="Tiers" title="Where you stand" />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {tiers.map((tier) => (
            <div
              key={tier.name}
              className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3 text-center"
            >
              <span
                className={`inline-block rounded px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${TIER_BADGE_CLASSES[tier.name]}`}
              >
                {tier.name}
              </span>
              <p className="mt-2 text-sm font-medium tabular-nums text-gray-700 dark:text-gray-300">
                {formatTierRange(tier)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-5">
        <SectionHeading eyebrow="Other numbers on your profile" title="Rating vs Match Win % vs match wins" />
        <div className="grid gap-4 sm:grid-cols-3">
          <IdeaCard icon={<Gauge className="w-5 h-5" />} title="Rating">
            How strong you are, with the ± showing how sure we are. Used to rank the leaderboards.
          </IdeaCard>
          <IdeaCard icon={<Percent className="w-5 h-5" />} title="Match Win %">
            Matches you won divided by matches you played. Game win % is the same idea for games (rounds): games you won divided by games you played.
            On the leaderboard, Match Win % ranks players with at least {MIN_MATCHES_FOR_MATCH_WIN_PERCENT} matches and Game win % ranks
            players with at least {MIN_ROUNDS_FOR_GAME_WIN_PERCENT} games. Below that, you are listed without a rank until you reach the minimum.
          </IdeaCard>
          <IdeaCard icon={<Crown className="w-5 h-5" />} title="Match wins">
            Finished matches where you came first. Each one is a crown in your trophy cabinet.
          </IdeaCard>
        </div>
      </section>

      <section className="space-y-5">
        <SectionHeading eyebrow="Just for fun" title="Streaks & milestones" />
        <div className="grid gap-4 sm:grid-cols-3">
          <IdeaCard icon={<Flame className="w-5 h-5" />} title="Hat-tricks and streak fire">
            Win three rounds in a row within a match for a hat-trick. Four, five and six in a row are
            counted too. While a streak of two or more is alive you get a 🔥 next to your name, and a
            match-win streak earns a ⚡. Rounds you sit out do not break a streak, and a new match starts
            fresh.
          </IdeaCard>
          <IdeaCard icon={<CalendarDays className="w-5 h-5" />} title="Days active">
            Every day you score in at least one round counts as an active day. Play on consecutive days to
            grow the streak; skip a whole day and it resets.
          </IdeaCard>
          <IdeaCard icon={<Award className="w-5 h-5" />} title="Milestones">
            Badges for round wins, match wins, matches played and streaks. You get a notification when you
            unlock one, and your profile shows what is next. They never affect your rating.
          </IdeaCard>
        </div>
      </section>

      <details className="group rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 p-5">
        <summary className="cursor-pointer list-none font-semibold text-gray-900 dark:text-white flex items-center justify-between">
          The exact model
          <span className="text-gray-400 transition group-open:rotate-45 text-xl leading-none">+</span>
        </summary>
        <div className="mt-4 space-y-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          <p>
            Each player has a skill estimate μ and an uncertainty σ. A new player starts at μ = {DEFAULT_MU}, σ ={' '}
            {DEFAULT_SIGMA.toFixed(2)}. Before each round, σ grows a little to allow for players changing over
            time, then the round is applied with a Plackett–Luce ranking update in the style of Weng and Lin
            (2011).
          </p>
          <pre className="overflow-x-auto rounded-lg bg-white dark:bg-gray-950 border border-gray-200 dark:border-gray-800 p-3 text-xs text-gray-800 dark:text-gray-200">
{`drift²        = σ² + τ²            τ = ${SKILL_DRIFT.toFixed(3)}
c²            = Σ (drift² + β²)    β = ${PERFORMANCE_NOISE.toFixed(3)}
share(i, g)   = e^(μi/c) / Σ e^(μj/c) over players at or behind place g
w             = table weight, log₂(players), between 1 and ${MAX_TABLE_WEIGHT}
gradient      = w · (1 / tied(i) − Σ share(i, g)) / c      g: places at or ahead of i
precision     = 1 / drift² + w · Σ share(i, g)·(1 − share(i, g)) / c²
σ'²           = 1 / precision          (never below ${SIGMA_FLOOR}²)
μ'            = μ + σ'² · gradient`}
          </pre>
          <p>
            The displayed rating is {TYPICAL_RATING} + {DISPLAY_SCALE} × (μ − {CONSERVATIVE_SIGMAS}σ − baseline),
            rounded, where the baseline is the cautious skill of a typical settled player. The ± is{' '}
            {DISPLAY_SCALE} × σ. Rounds with fewer than two players are skipped, and a player who quits after a
            round is ranked last in that round.
          </p>
        </div>
      </details>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/profile"
          className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700"
        >
          See your rating
        </Link>
        <Link
          href="/rules"
          className="rounded-lg border border-gray-300 dark:border-gray-700 px-4 py-2 font-medium text-gray-700 dark:text-gray-300 transition hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          Game rules
        </Link>
      </div>
    </article>
  );
}
