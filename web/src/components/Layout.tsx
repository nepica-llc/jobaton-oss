import { useState, useEffect } from "react";
import { NavLink, Outlet, Link } from "react-router-dom";
import { FileText, Settings, Briefcase, User, ClipboardList, LayoutDashboard, Crown, FolderSync, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import ProfileSwitcher from "./ProfileSwitcher";
import Onboarding from "./Onboarding";

const nav = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/resume", icon: FileText, label: "Base Resumes" },
  { to: "/jobs", icon: ClipboardList, label: "Jobs" },
  { to: "/profile", icon: User, label: "Profile" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

function SyncButton() {
  const [hasFolder, setHasFolder] = useState(false);
  const [syncing, setSyncing] = useState(false);
  useEffect(() => { api.getSettings().then((s: any) => setHasFolder(!!s?.sync_folder)).catch(() => {}); }, []);
  if (!hasFolder) return null;
  return (
    <button
      onClick={async () => { setSyncing(true); try { const r = await api.sync(); toast.success(`Synced ${r.jobs} jobs, ${r.resumes} resumes, ${r.coverLetters} cover letters`); } catch (e: any) { toast.error(e.message || "Sync failed"); } finally { setSyncing(false); } }}
      disabled={syncing}
      title="Sync to local folder"
      className="p-1.5 rounded-md text-[#888] hover:text-white hover:bg-white/[0.06] transition-all disabled:opacity-50"
    >
      {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderSync className="h-4 w-4" />}
    </button>
  );
}

export default function Layout() {
  return (
    <div className="min-h-screen th-bg flex flex-col transition-colors">
      {/* Top nav */}
      <header className="glass-header sticky top-0 z-20">
        <div className="max-w-[1440px] mx-auto px-8">
          <div className="flex items-center h-14 gap-6">
            <Link to="/" className="flex items-center gap-2 shrink-0 hover:opacity-80 transition-opacity">
              <img src="/logo.png" alt="Jobaton" className="h-6 w-6 rounded object-contain" />
              <span className={`font-semibold text-sm text-white`}>
                Jobaton <span className={`text-[0.667rem] font-normal text-[#777]`}>OSS</span>
              </span>
            </Link>

            <nav className="flex items-center gap-0.5 overflow-x-auto flex-1">
              {nav.map(({ to, icon: Icon, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  data-tour={`nav-${to}`}
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[0.867rem] font-medium transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#028FA2]/50 ${
                      isActive
                        ? "text-white bg-white/[0.06]"
                        : "text-[#888] hover:text-white"
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </NavLink>
              ))}
            </nav>

            <SyncButton />
            <ProfileSwitcher />

            <a
              href="https://jobaton.com"
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-center gap-1.5 px-2.5 py-1 text-[0.733rem] font-medium rounded-md transition-all shrink-0 text-amber-400 border border-amber-400/20 hover:bg-amber-400/5`}
            >
              <Crown className="h-3 w-3" /> Pro
            </a>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 overflow-x-hidden">
        <div className="max-w-[1440px] mx-auto px-8 py-8">
          <Outlet />
        </div>
      </main>
      <Onboarding />

      {/* Footer */}
      <footer className="glass-footer py-3">
        <div className={`max-w-[1440px] mx-auto px-8 flex items-center justify-between text-[0.733rem] text-[#777]`}>
          <span>Jobaton OSS: self-hosted AI career toolkit</span>
          <a href="https://jobaton.com" target="_blank" rel="noopener noreferrer" className="hover:text-[#028FA2] transition-colors">
            jobaton.com
          </a>
        </div>
      </footer>
    </div>
  );
}
