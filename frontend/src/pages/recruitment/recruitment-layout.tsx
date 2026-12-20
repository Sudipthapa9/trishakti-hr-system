import { NavLink, Outlet, useSearchParams } from "react-router-dom";
export function RecruitmentLayout() {
  const [params] = useSearchParams();
  return (
    <div className="grid min-w-0 gap-5">
      <nav
        aria-label="Recruitment views"
        className="flex w-full flex-wrap gap-1 rounded-xl border bg-white p-1.5"
      >
        {[
          ["/recruitment/screening", "Screening"],
          ["/recruitment", "Applicants"],
          ["/recruitment/pipeline", "Pipeline"],
        ].map(([to, label]) => (
          <NavLink
            key={to}
            end
            to={{ pathname: to, search: params.toString() }}
            className={({ isActive }) =>
              "rounded-lg px-4 py-2 text-sm font-medium " +
              (isActive
                ? "bg-primary text-primary-foreground"
                : "hover:bg-emerald-50")
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
