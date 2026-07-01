import { Shuttle } from "@/components/Shuttle";
import { logoutAction } from "@/lib/actions/auth";

export function TopBar() {
  return (
    <div className="dk-top">
      <div className="dk-top-in">
        <div className="brand">
          <Shuttle />
          <span>DropKings</span>
          <span className="tag">Organizer</span>
        </div>
        <form action={logoutAction}>
          <button type="submit" className="signout">
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
