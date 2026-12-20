import { lazy, Suspense } from "react";
import { AuthProvider } from "@/auth/AuthProvider";
/**
 * Declares public and authenticated routes. Layout and authentication behavior live in their own modules.
 */
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthSessionGate } from "@/auth/AuthSessionGate";
import { ProtectedRoute } from "@/auth/ProtectedRoute";
import {
  DashboardRoute,
  JobsRoute,
  NewJobRoute,
  EditJobRoute,
  CandidatesRoute,
  ScreeningRankingRoute,
  CommunicationRoute,
  OfferGenerationRoute,
} from "@/routes/workspace-pages";

const AuthLanding = lazy(() =>
  import("@/pages/auth/auth-landing").then((m) => ({ default: m.AuthLanding })),
);
const AccountReviewPage = lazy(() =>
  import("@/pages/auth/account-review-page").then((m) => ({ default: m.AccountReviewPage })),
);
const WorkspaceLayout = lazy(() =>
  import("@/layouts/WorkspaceLayout").then((m) => ({
    default: m.WorkspaceLayout,
  })),
);
const WorkspaceNotFoundPage = lazy(() =>
  import("@/pages/WorkspaceNotFoundPage").then((m) => ({
    default: m.WorkspaceNotFoundPage,
  })),
);
const InterviewsPage = lazy(() =>
  import("@/pages/interviews/interviews-page").then((m) => ({
    default: m.InterviewsPage,
  })),
);
const OffersPage = lazy(() => import("@/pages/offers/offers-page"));
const RecruitmentLayout = lazy(() =>
  import("@/pages/recruitment/recruitment-layout").then((m) => ({
    default: m.RecruitmentLayout,
  })),
);
const EmployeeRecordPage = lazy(() =>
  import("@/pages/employees/employee-record-page").then((m) => ({
    default: m.EmployeeRecordPage,
  })),
);
const ApplicationConfirmationPage = lazy(() =>
  import("@/pages/public/application-confirmation-page").then((m) => ({
    default: m.ApplicationConfirmationPage,
  })),
);
const JobDetailsPage = lazy(() =>
  import("@/pages/public/job-details-page").then((m) => ({
    default: m.JobDetailsPage,
  })),
);
const CareersLayout = lazy(() =>
  import("@/pages/public/CareersLayout").then((m) => ({
    default: m.CareersLayout,
  })),
);
const CareersPage = lazy(() =>
  import("@/pages/public/careers-page").then((m) => ({
    default: m.CareersPage,
  })),
);
const CandidateDetailPage = lazy(() =>
  import("@/pages/candidates/candidate-detail-page").then((m) => ({
    default: m.CandidateDetailPage,
  })),
);
const ApplicationsPage = lazy(() =>
  import("@/pages/applications/applications-page").then((m) => ({
    default: m.ApplicationsPage,
  })),
);
const PublicNotFoundPage = lazy(() =>
  import("@/pages/public/not-found-page").then((m) => ({
    default: m.PublicNotFoundPage,
  })),
);

export default function App() {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-6">
          Loading...
        </p>
      }
    >
      <Routes>
        <Route path="/404" element={<PublicNotFoundPage />} />
        <Route element={<CareersLayout />}>
          <Route path="/careers" element={<CareersPage />} />
          <Route path="/careers/:jobId" element={<JobDetailsPage />} />
          <Route
            path="/careers/:jobId/application"
            element={<JobDetailsPage />}
          />
        </Route>
        <Route
          path="/careers/:jobId/application/confirmation"
          element={<ApplicationConfirmationPage />}
        />
        <Route path="/careers/*" element={<PublicNotFoundPage />} />
        <Route
          element={
            <AuthProvider>
              <AuthSessionGate />
            </AuthProvider>
          }
        >
          <Route
            path="/sign-up"
            element={<AuthLanding key="signup" mode="signup" />}
          />
          <Route
            path="/forgot-password"
            element={<AuthLanding key="forgot" mode="forgot" />}
          />
          <Route
            path="/reset-password"
            element={<AuthLanding key="reset" mode="reset" />}
          />
          <Route path="/account-requests/:id" element={<AccountReviewPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<WorkspaceLayout />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardRoute />} />
              <Route path="/jobs" element={<JobsRoute />} />
              <Route path="/recruitment" element={<RecruitmentLayout />}>
                <Route index element={<ApplicationsPage />} />
                <Route path="pipeline" element={<CandidatesRoute />} />
                <Route path="screening" element={<ScreeningRankingRoute />} />
              </Route>
              <Route
                path="/applications"
                element={<Navigate to="/recruitment" replace />}
              />
              <Route path="/jobs/new" element={<NewJobRoute />} />
              <Route path="/jobs/:jobId/edit" element={<EditJobRoute />} />
              <Route
                path="/candidates"
                element={<Navigate to="/recruitment/pipeline" replace />}
              />
              <Route
                path="/candidates/:candidateId"
                element={<CandidateDetailPage />}
              />
              <Route
                path="/screening"
                element={<Navigate to="/recruitment/screening" replace />}
              />
              <Route
                path="/screening/:candidateId"
                element={<Navigate to="/screening" replace />}
              />
              <Route path="/interviews" element={<InterviewsPage />} />
              <Route path="/communication" element={<CommunicationRoute />} />
              <Route path="/offers" element={<OffersPage />} />
              <Route path="/offers/new" element={<OfferGenerationRoute />} />
              <Route
                path="/offers/:offerId"
                element={<OfferGenerationRoute />}
              />
              <Route
                path="/onboarding/*"
                element={<Navigate to="/employees" replace />}
              />
              <Route path="/employees" element={<EmployeeRecordPage />} />
              <Route
                path="/employees/:employeeId"
                element={<EmployeeRecordPage />}
              />
              <Route path="*" element={<WorkspaceNotFoundPage />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
