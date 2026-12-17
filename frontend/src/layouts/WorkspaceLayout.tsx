/**
 * Combines shared navigation with database jobs; Outlet renders the selected workspace page.
 */
import { Suspense, useEffect, useState } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  FileText,
  LayoutDashboard,
  Mail,
  ScanSearch,
  UserRound,
  Users,
  UserRoundCheck,
} from "lucide-react";
import { matchPath, Outlet, useLocation } from "react-router-dom";
import { AppShell, type NavItem } from "@/components/Layout/app-shell";
import { useAuth } from "@/auth/auth-context";
import { WorkspaceContext } from "@/data/workspace-context";
import {
  requestJobs,
  saveJob,
  updateJob,
  type JobChanges,
} from "@/data/jobs-api";
import type { Job, JobStatus } from "@/types/hr";

// Keep navigation labels, icons, and destinations in one shared list.
const navigationItems: NavItem[] = [
  { label: "Overview", icon: LayoutDashboard, to: "/dashboard" },
  { label: "Jobs", icon: BriefcaseBusiness, to: "/jobs" },
  { label: "Applications", icon: FileText, to: "/applications" },
  { label: "Candidates", icon: Users, to: "/candidates" },
  { label: "AI screening", icon: ScanSearch, to: "/screening" },
  { label: "Interviews", icon: CalendarDays, to: "/interviews" },
  { label: "Communication", icon: Mail, to: "/communication" },
  { label: "Offers", icon: FileText, to: "/offers/new" },
  {
    label: "Onboarding",
    icon: UserRoundCheck,
    to: "/onboarding",
  },
  { label: "Employees", icon: UserRound, to: "/employees" },
];

// Combines shared navigation with database jobs; Outlet renders the selected workspace page.
export function WorkspaceLayout() {
  const { username, roleLabel, logout } = useAuth();
  // Keep jobs in component state; updates trigger a render.
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState<string | null>(null);

  const { pathname } = useLocation();
  const needsJobs = [
    "/jobs",
    "/jobs/:jobId/edit",
    "/applications",
    "/candidates",
    "/screening",
  ].some((pattern) => matchPath(pattern, pathname));

  useEffect(() => {
    if (!needsJobs || !jobsLoading) return;
    const controller = new AbortController();
    requestJobs(controller.signal)
      .then((records) => {
        if (!controller.signal.aborted) setJobs(records);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setJobsError(
            error instanceof Error ? error.message : "Could not load jobs.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setJobsLoading(false);
      });
    return () => controller.abort();
  }, [needsJobs, jobsLoading]);

  async function editJob(id: string, changes: JobChanges) {
    const saved = await updateJob(id, changes);
    setJobs((current) => current.map((job) => (job.id === id ? saved : job)));
  }

  async function updateJobStatus(id: string, status: JobStatus) {
    await editJob(id, { status });
  }

  // Add the saved database record only after the API confirms creation.
  async function createJob(newJob: Omit<Job, "id" | "applicants">) {
    const saved = await saveJob(newJob);
    setJobs((current) => [saved, ...current]);
  }

  return (
    <WorkspaceContext.Provider
      value={{
        jobs,
        jobsLoading,
        jobsError,
        updateJobStatus,
        editJob,
        createJob,
      }}
    >
      <AppShell
        navItems={navigationItems}
        username={username}
        roleLabel={roleLabel}
        onLogout={logout}
      >
        {/* Render the child route selected by React Router. */}
        <Suspense
          fallback={
            <p role="status" className="p-4">
              Loading...
            </p>
          }
        >
          <Outlet />
        </Suspense>
      </AppShell>
    </WorkspaceContext.Provider>
  );
}
