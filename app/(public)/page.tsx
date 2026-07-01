import Link from "next/link";
import type { Metadata } from "next";
import {
  getLeagueDetail,
  listLeaguesForIndex,
  type LeagueDetail,
} from "@/lib/db/queries";
import { standingsFromDetail } from "@/lib/standings-view";
import { qualifierCount } from "@/lib/domain/bracket";
import {
  monthYear,
  stageLabel,
  statePill,
  structureLabel,
  structureLine,
} from "@/lib/public/format";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "DropKings — badminton doubles leagues",
  description:
    "Follow the current hyper-local badminton doubles league live, and browse every past season: standings, results, the bracket and the champion. No login.",
};

function championName(detail: LeagueDetail): string | null {
  const final = detail.knockoutMatches.find((m) => m.bracketSlot === "F");
  if (final?.status === "recorded" && final.winnerTeamId) {
    return (
      detail.teams.find((t) => t.id === final.winnerTeamId)?.displayName ?? null
    );
  }
  return null;
}

export default async function IndexPage() {
  const { current, archived } = await listLeaguesForIndex();

  const currentDetail = current ? await getLeagueDetail(current.id) : null;
  const archivedDetails = await Promise.all(
    archived.map((l) => getLeagueDetail(l.id)),
  );

  return (
    <section>
      <div className="eyebrow">Recreational badminton · doubles</div>
      <h1 className="h-xl">
        Every league,
        <br />
        always current.
      </h1>
      <p className="sub">
        Follow the current doubles league as it plays out, and browse every past
        season — live standings, every result, the bracket and the champion. No
        login.
      </p>

      <div className="section-head">
        <h3 className="eyebrow">Now playing</h3>
      </div>
      {current && currentDetail ? (
        <NowPlaying league={current} detail={currentDetail} />
      ) : (
        <div className="live-card">
          <div className="live-top">
            <div>
              <h2 className="h-lg">No league in progress</h2>
              <div className="live-meta">
                <span>Check back soon — a new league starts here.</span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="section-head">
        <h3 className="eyebrow">Past leagues</h3>
        <span className="count">
          {archived.length} archived
        </span>
      </div>
      {archived.length === 0 ? (
        <div className="rows">
          <div className="row">
            <div className="mid">
              <div className="name" style={{ color: "var(--faint)" }}>
                No archived leagues yet
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rows">
          {archived.map((league, i) => {
            const detail = archivedDetails[i];
            const champ = detail ? championName(detail) : null;
            const pill = statePill(league.state);
            const isAbandoned = league.state === "abandoned";
            const when = monthYear(
              league.completedAt ?? league.abandonedAt ?? league.createdAt,
            );
            return (
              <Link
                href={`/leagues/${league.id}`}
                className={`row${isAbandoned ? " muted" : ""}`}
                key={league.id}
              >
                <div className="pillcol">
                  <span className={`pill ${pill.pill}`}>
                    <span className="ld" />
                    {pill.label}
                  </span>
                </div>
                <div className="mid">
                  <div className="name">{league.name}</div>
                  <div className="info">
                    <span>{structureLine(league)}</span>
                    <i className="dot" />
                    <span>{detail?.teams.length ?? 0} teams</span>
                    {when && (
                      <>
                        <i className="dot" />
                        <span>{when}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="end">
                  {isAbandoned ? (
                    <span className="note">Discarded mid-season</span>
                  ) : champ ? (
                    <div>
                      <div className="wlabel">Champion</div>
                      <div className="wname">{champ}</div>
                    </div>
                  ) : null}
                  <span className="arr2">→</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function NowPlaying({
  league,
  detail,
}: {
  league: NonNullable<Awaited<ReturnType<typeof listLeaguesForIndex>>["current"]>;
  detail: LeagueDetail;
}) {
  const pill = statePill(league.state);
  const total = detail.groupMatches.length;
  const recorded = detail.groupMatches.filter(
    (m) => m.status === "recorded",
  ).length;
  const pct = total > 0 ? Math.round((recorded / total) * 100) : 0;
  const standings = standingsFromDetail(detail);
  const qc = qualifierCount(detail.teams.length);
  const top = standings.slice(0, 3);

  return (
    <Link href={`/leagues/${league.id}`} className="live-card">
      <div className="live-top">
        <div>
          <h2 className="h-lg">{league.name}</h2>
          <div className="live-meta">
            <span>{stageLabel(league.state)}</span>
            <i className="dot" />
            <span>{structureLabel(league.structure)}</span>
          </div>
          <div className="stats">
            <div className="stat">
              <span className="k">Teams</span>
              <span className="v">{detail.teams.length}</span>
            </div>
            <div className="stat">
              <span className="k">Matches</span>
              <span className="v">
                {recorded} / {total}
              </span>
            </div>
            <div className="stat">
              <span className="k">Format</span>
              <span className="v small">Best of 3</span>
            </div>
          </div>
          {total > 0 && (
            <div className="bar-prog">
              <span style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
        <span className={`pill ${pill.pill}`}>
          {pill.led && <span className="led" />}
          {!pill.led && <span className="ld" />}
          {pill.label}
        </span>
      </div>
      {top.length > 0 && (
        <div className="mini">
          <div className="mini-h">Top of the table</div>
          {top.map((row) => (
            <div className="mini-row" key={row.teamId}>
              <span className="rk">{row.rank}</span>
              <span className="tm">
                {row.displayName}
                {row.rank <= qc && <i className="qd" />}
              </span>
              <span className="pt">{row.points}</span>
            </div>
          ))}
          <div className="mini-foot">
            <span>
              Top {qc} of {detail.teams.length} advance to the playoff
            </span>
            <span className="go">
              View league <span className="arr">→</span>
            </span>
          </div>
        </div>
      )}
    </Link>
  );
}
