import Link from "next/link";
import { Shuttle } from "@/components/Shuttle";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="pub">
      <div className="bar">
        <div className="bar-in">
          <Link href="/" className="brand">
            <Shuttle />
            <span>DropKings</span>
          </Link>
          <Link href="/admin/login" className="signin">
            Organizer sign in
          </Link>
        </div>
      </div>

      <main className="wrap">{children}</main>

      <footer className="foot">
        <span>DropKings · single-organizer league tool</span>
        <span>Hyper-local badminton doubles</span>
      </footer>
    </div>
  );
}
