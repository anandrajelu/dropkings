import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  getLeagueDetail,
  listAllLeagues,
  type LeagueDetail,
  type MatchWithGames,
} from "@/lib/db/queries";
import { standingsFromDetail } from "@/lib/standings-view";
import { qualifierCount } from "@/lib/domain/bracket";
import {
  fullDate,
  stageLabel,
  statePill,
  structureLine,
} from "@/lib/public/format";
import { LeagueTabs } from "@/components/public/LeagueTabs";

export const revalidate = 300;

export async function generateStaticParams() {
  const leagues = await listAllLeagues();
  return leagues.map((l) => ({ id: l.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const detail = await getLeagueDetail(id);
  if (!detail) return { title: "League not found" };
  const { league } = detail;
  return {
    title: league.name,
    description: `${league.name} — ${structureLine(league)}, ${detail.teams.length} teams. Live standings, results, bracket and champion.`,
    alternates: { canonical: `/leagues/${league.id}` },
  };
}

function nameMap(detail: LeagueDetail): Map<string, string> {
  const m = new Map<string, string>();
  for (const t of detail.teams) m.set(t.id, t.displayName);
  return m;
}

function gamesWon(m: MatchWithGames, side: "a" | "b"): number {
  return m.games.filter((g) =>
    side === "a" ? g.teamAPoints > g.teamBPoints : g.teamBPoints > g.teamAPoints,
  ).length;
}

export default async function LeagueDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getLeagueDetail(id);
  if (!detail) notFound();

  const { league } = detail;
  const pill = statePill(league.state);
  const isComplete = league.state === "complete";
  const hasKnockout =
    league.state === "knockout" || league.state === "complete";

  const total = detail.groupMatches.length;
  const recorded = detail.groupMatches.filter(
    (m) => m.status === "recorded",
  ).length;

  const standingsPanel = (
    <StandingsBlock key="stand" detail={detail} seedTags={isComplete} />
  );
  const fixturesPanel = <FixturesBlock key="fix" detail={detail} />;
  const bracketPanel = (
    <BracketBlock key="brk" detail={detail} hasKnockout={hasKnockout} />
  );

  const tabs = isComplete
    ? [
        { id: "brk", label: "Bracket" },
        { id: "stand", label: "Group table" },
        { id: "fix", label: "Group fixtures" },
      ]
    : [
        { id: "stand", label: "Standings" },
        { id: "fix", label: "Fixtures" },
        { id: "brk", label: "Bracket" },
      ];
  const panels = isComplete
    ? [bracketPanel, standingsPanel, fixturesPanel]
    : [standingsPanel, fixturesPanel, bracketPanel];

  return (
    <section>
      <Link href="/" className="back">
        ← All leagues
      </Link>
      <div className="detail-head">
        <div>
          <div className="eyebrow">{stageLabel(league.state)}</div>
          <h2 className="h-xl" style={{ fontSize: "clamp(30px,5vw,46px)" }}>
            {league.name}
          </h2>
          <div className="detail-meta">
            <span>{structureLine(league)}</span>
            <i className="dot" />
            <span>{detail.teams.length} teams</span>
            {league.startedAt && (
              <>
                <i className="dot" />
                <span>Started {fullDate(league.startedAt)}</span>
              </>
            )}
            {total > 0 && (
              <>
                <i className="dot" />
                <span>
                  {recorded} / {total} matches
                </span>
              </>
            )}
          </div>
        </div>
        <span className={`pill ${pill.pill}`}>
          {pill.led ? <span className="led" /> : <span className="ld" />}
          {pill.label}
        </span>
      </div>

      <ChampStrip detail={detail} />

      <LeagueTabs tabs={tabs} panels={panels} initial={0} />
    </section>
  );
}

function ChampStrip({ detail }: { detail: LeagueDetail }) {
  const names = nameMap(detail);
  const final = detail.knockoutMatches.find((m) => m.bracketSlot === "F");
  if (!final || final.status !== "recorded" || !final.winnerTeamId) return null;

  const champ = names.get(final.winnerTeamId) ?? "—";
  const loserId =
    final.winnerTeamId === final.teamAId ? final.teamBId : final.teamAId;
  const loser = loserId ? names.get(loserId) ?? "—" : "—";
  const scores = final.games
    .map((g) => `${g.teamAPoints}–${g.teamBPoints}`)
    .join(", ");

  return (
    <div className="champ-strip">
      <div>
        <div className="eb">★ CHAMPION</div>
        <div className="nm">{champ}</div>
        <div className="def">
          def. {loser} in the final · {scores}
        </div>
      </div>
      <svg
        className="trophy"
        width="54"
        height="54"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path d="M6 4h12v3a6 6 0 0 1-12 0V4Z" stroke="#2347F0" strokeWidth="1.4" />
        <path
          d="M6 5H3v2a3 3 0 0 0 3 3 M18 5h3v2a3 3 0 0 1-3 3"
          stroke="#2347F0"
          strokeWidth="1.4"
        />
        <path d="M9 16h6v3H9z M8 20h8" stroke="#2347F0" strokeWidth="1.4" />
      </svg>
    </div>
  );
}

function StandingsBlock({
  detail,
  seedTags,
}: {
  detail: LeagueDetail;
  seedTags: boolean;
}) {
  const rows = standingsFromDetail(detail);
  const qc = qualifierCount(detail.teams.length);

  return (
    <div className="tbl-wrap">
      <table>
        <thead>
          <tr>
            <th className="l">Team</th>
            <th>P</th>
            <th>W</th>
            <th>L</th>
            <th className="hide">GD</th>
            <th className="hide">PD</th>
            <th>Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const qualifies = r.rank <= qc;
            const isCut = r.rank === qc;
            return (
              <tr
                key={r.teamId}
                className={`${qualifies ? "q" : ""} ${isCut ? "cut" : ""}`}
              >
                <td className="l">
                  <div className="team-cell">
                    <span className="rank">{r.rank}</span>
                    <span
                      className="tname"
                      style={
                        qualifies
                          ? undefined
                          : { fontWeight: 500, color: "var(--muted)" }
                      }
                    >
                      {r.displayName}
                    </span>
                    {qualifies && (
                      <span className="qtag">
                        {seedTags ? `Seed ${r.rank}` : "Q"}
                      </span>
                    )}
                  </div>
                </td>
                <td>{r.played}</td>
                <td>{r.won}</td>
                <td>{r.lost}</td>
                <td className="hide">{fmtDiff(r.gameDiff)}</td>
                <td className="hide">{fmtDiff(r.pointDiff)}</td>
                <td className="pts">{r.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!seedTags && rows.length > qc && (
        <div className="cutnote">
          <span>Qualification cut line</span>
          <span className="ln" />
          <span>top {qc} advance</span>
        </div>
      )}
      <div className="tbl-foot">
        Tie-breaks: match points → game difference → point difference.
      </div>
    </div>
  );
}

function fmtDiff(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0";
}

function FixturesBlock({ detail }: { detail: LeagueDetail }) {
  const names = nameMap(detail);

  if (detail.groupMatches.length === 0) {
    return (
      <div className="tbl-wrap">
        <div className="tbl-foot">
          Fixtures appear once the league starts.
        </div>
      </div>
    );
  }

  return (
    <div className="fx">
      {detail.groupMatches.map((m, i) => {
        const recorded = m.status === "recorded";
        const winnerIsA = m.winnerTeamId === m.teamAId;
        const a = names.get(m.teamAId ?? "") ?? "—";
        const b = names.get(m.teamBId ?? "") ?? "—";
        return (
          <div className="fx-row" key={m.id}>
            <span className="fx-n">{String(i + 1).padStart(2, "0")}</span>
            <div className="fx-teams">
              <div className={`side${recorded && winnerIsA ? " w" : ""}`}>
                <span className="wd" />
                <span className="nm">{a}</span>
              </div>
              <div className={`side${recorded && !winnerIsA ? " w" : ""}`}>
                <span className="wd" />
                <span className="nm">{b}</span>
              </div>
            </div>
            <div className="scores">
              {recorded ? (
                m.games.map((g, gi) => (
                  <span className="gm" key={gi}>
                    {g.teamAPoints > g.teamBPoints ? (
                      <>
                        <b>{g.teamAPoints}</b>–{g.teamBPoints}
                      </>
                    ) : (
                      <>
                        {g.teamAPoints}–<b>{g.teamBPoints}</b>
                      </>
                    )}
                  </span>
                ))
              ) : (
                <span className="pending">Not played</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BracketBlock({
  detail,
  hasKnockout,
}: {
  detail: LeagueDetail;
  hasKnockout: boolean;
}) {
  if (!hasKnockout) {
    return (
      <div className="brk-stage">
        <div className="brk-empty">
          <svg
            className="ic"
            width="42"
            height="42"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 6h6v5h4V6h6 M14 11h4v7h-4 M4 6v12h6v-7"
              stroke="#98A1AE"
              strokeWidth="1.3"
            />
            <circle cx="20.5" cy="8" r="2.4" fill="#2347F0" />
          </svg>
          <h4>The bracket opens at the playoff</h4>
          <p>
            Once every group match is recorded, the top qualifiers are seeded
            into the bracket and converge here on the final. Check back after the
            group stage wraps.
          </p>
        </div>
      </div>
    );
  }

  const names = nameMap(detail);
  const bySlot = new Map<string, MatchWithGames>();
  for (const k of detail.knockoutMatches) {
    if (k.bracketSlot) bySlot.set(k.bracketSlot, k);
  }
  const sf1 = bySlot.get("SF1");
  const sf2 = bySlot.get("SF2");
  const final = bySlot.get("F");

  const trophy = (
    <svg className="trophy-c" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 4h12v3a6 6 0 0 1-12 0V4Z" stroke="#2347F0" strokeWidth="1.4" />
      <path
        d="M6 5H3v2a3 3 0 0 0 3 3 M18 5h3v2a3 3 0 0 1-3 3"
        stroke="#2347F0"
        strokeWidth="1.4"
      />
      <path d="M9 16h6v3H9z M8 20h8" stroke="#2347F0" strokeWidth="1.4" />
      <circle cx="12" cy="9.5" r="1.6" fill="#2347F0" />
    </svg>
  );

  const finalCard = final ? (
    <div className="centre">
      {trophy}
      <div className="fin-label">FINAL</div>
      <div className="fin-card">
        <KoSlot
          seed={sf1 ? "S1" : "1"}
          name={final.teamAId ? names.get(final.teamAId) ?? "—" : "Awaiting SF1"}
          score={final.status === "recorded" ? gamesWon(final, "a") : null}
          win={
            final.status === "recorded" && final.winnerTeamId === final.teamAId
          }
        />
        <KoSlot
          seed={sf2 ? "S2" : "2"}
          name={final.teamBId ? names.get(final.teamBId) ?? "—" : "Awaiting SF2"}
          score={final.status === "recorded" ? gamesWon(final, "b") : null}
          win={
            final.status === "recorded" && final.winnerTeamId === final.teamBId
          }
        />
      </div>
      {final.status === "recorded" && (
        <div className="fin-score">
          {final.games
            .map((g) => `${g.teamAPoints}–${g.teamBPoints}`)
            .join(", ")}
        </div>
      )}
      {final.status === "recorded" && final.winnerTeamId && (
        <div className="champ-line">
          ★ CHAMPION — {(names.get(final.winnerTeamId) ?? "—").toUpperCase()}
        </div>
      )}
    </div>
  ) : null;

  // 3-team leagues: single Final, no semifinals → centre-only layout.
  if (!sf1 || !sf2) {
    return (
      <div className="brk-stage">
        <div className="brk-head">Road to the title · {detail.league.name}</div>
        <div
          style={{
            position: "relative",
            zIndex: 2,
            maxWidth: 320,
            margin: "0 auto",
          }}
        >
          {finalCard}
        </div>
        <div className="brk-foot">
          A 3-team league sends the top two straight to a single Final.
        </div>
      </div>
    );
  }

  return (
    <div className="brk-stage">
      <div className="brk-head">Road to the title · {detail.league.name}</div>
      <div className="brk-grid">
        <div className="sfl">
          <div className="kcap">Semifinal · Seed 1 v 4</div>
          <SfCard match={sf1} seedA="1" seedB="4" names={names} />
        </div>
        <div
          className={`conn l${
            sf1.status === "recorded" ? " adv" : ""
          }`}
        >
          <div className="line" />
          <div className="node" />
        </div>
        <div className="centre-cell">{finalCard}</div>
        <div
          className={`conn r${
            sf2.status === "recorded" ? " adv" : ""
          }`}
        >
          <div className="line" />
          <div className="node" />
        </div>
        <div className="sfr">
          <div className="kcap">Semifinal · Seed 2 v 3</div>
          <SfCard match={sf2} seedA="2" seedB="3" names={names} />
        </div>
      </div>
      <div className="brk-foot">
        Top 4 seeded into the semifinals (1 v 4, 2 v 3) converging on the final.
      </div>
    </div>
  );
}

function SfCard({
  match,
  seedA,
  seedB,
  names,
}: {
  match: MatchWithGames;
  seedA: string;
  seedB: string;
  names: Map<string, string>;
}) {
  const rec = match.status === "recorded";
  return (
    <div className="kc">
      <KoSlot
        seed={seedA}
        name={match.teamAId ? names.get(match.teamAId) ?? "—" : "—"}
        score={rec ? gamesWon(match, "a") : null}
        win={rec && match.winnerTeamId === match.teamAId}
      />
      <KoSlot
        seed={seedB}
        name={match.teamBId ? names.get(match.teamBId) ?? "—" : "—"}
        score={rec ? gamesWon(match, "b") : null}
        win={rec && match.winnerTeamId === match.teamBId}
      />
    </div>
  );
}

function KoSlot({
  seed,
  name,
  score,
  win,
}: {
  seed: string;
  name: string;
  score: number | null;
  win: boolean;
}) {
  return (
    <div className={`ks${win ? " w" : ""}`}>
      <span className="seed">{seed}</span>
      <span className="nm">{name}</span>
      <span className="sc">{score ?? ""}</span>
    </div>
  );
}
