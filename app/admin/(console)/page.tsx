import {
  getCurrentLeague,
  getLeagueDetail,
  listLeaguesForIndex,
  type LeagueDetail,
} from "@/lib/db/queries";
import { LeagueBar } from "@/components/admin/LeagueBar";
import { Stepper } from "@/components/admin/Stepper";
import { CreateLeague } from "@/components/admin/stages/CreateLeague";
import { SetupStage } from "@/components/admin/stages/SetupStage";
import { FixturesStage } from "@/components/admin/stages/FixturesStage";
import { ResultsStage } from "@/components/admin/stages/ResultsStage";
import { PlayoffStage } from "@/components/admin/stages/PlayoffStage";
import { CompleteStage } from "@/components/admin/stages/CompleteStage";

function Stage({ detail }: { detail: LeagueDetail }) {
  const { league } = detail;
  switch (league.state) {
    case "setup":
      return <SetupStage detail={detail} />;
    case "group":
      return league.fixturesLocked ? (
        <ResultsStage detail={detail} />
      ) : (
        <FixturesStage detail={detail} />
      );
    case "knockout":
      return <PlayoffStage detail={detail} />;
    case "complete":
      return <CompleteStage detail={detail} />;
    default:
      return null;
  }
}

export default async function ConsoleHome() {
  const current = await getCurrentLeague();

  if (!current) {
    // No active league: surface the most recently completed one (Complete view),
    // otherwise the create screen.
    const { archived } = await listLeaguesForIndex();
    const recent = archived[0];
    if (recent && recent.state === "complete") {
      const detail = await getLeagueDetail(recent.id);
      if (detail) {
        return (
          <>
            <LeagueBar league={recent} teamCount={detail.teams.length} />
            <Stepper state="complete" />
            <CompleteStage detail={detail} />
          </>
        );
      }
    }
    return <CreateLeague />;
  }

  const detail = await getLeagueDetail(current.id);
  if (!detail) return <CreateLeague />;

  return (
    <>
      <LeagueBar league={current} teamCount={detail.teams.length} />
      <Stepper state={current.state} />
      <Stage detail={detail} />
    </>
  );
}
