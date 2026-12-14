import { AuthLanding } from "@/pages/auth/auth-landing";
/**
 * Declares public and authenticated routes. Layout and authentication behavior live in their own modules.
 */
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthSessionGate } from "@/auth/AuthSessionGate";
import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { WorkspaceLayout } from "@/layouts/WorkspaceLayout";
import { WorkspaceNotFoundPage } from "@/pages/WorkspaceNotFoundPage";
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
import { InterviewsPage } from "@/pages/interviews/interviews-page";
import { OnboardingPage } from "@/pages/onboarding/onboarding-page";
import { EmployeeRecordPage } from "@/pages/employees/employee-record-page";
import { ApplicationConfirmationPage } from "@/pages/public/application-confirmation-page";
import { JobDetailsPage } from "@/pages/public/job-details-page";
import { CareersPage } from "@/pages/public/careers-page";
import { CandidateDetailPage } from "@/pages/candidates/candidate-detail-page";
import { ApplicationsPage } from "@/pages/applications/applications-page";
import { PublicNotFoundPage } from "@/pages/public/not-found-page";

// Declares public and authenticated routes. Layout and authentication behavior live in their own modules.
export default function App() {
  return (
    <Routes>
      {/* Declare this URL match or nested layout boundary. */}
      <Route element={<AuthSessionGate />}>
        {/* Declare this URL match or nested layout boundary. */}
        <Route path="/sign-up" element={<AuthLanding key="signup" mode="signup" />} />
        <Route path="/forgot-password" element={<AuthLanding key="forgot" mode="forgot" />} />
        <Route path="/reset-password" element={<AuthLanding key="reset" mode="reset" />} />
        <Route path="/404" element={<PublicNotFoundPage />} />
        {/* Declare this URL match or nested layout boundary. */}
        <Route path="/careers" element={<CareersPage />} />
        {/* Declare this URL match or nested layout boundary. */}
        <Route
          path="/careers/:jobId"
          element={<JobDetailsPage />}
        />
        {/* Declare this URL match or nested layout boundary. */}
        <Route
          path="/careers/:jobId/application"
          element={<JobDetailsPage />}
        />
        {/* Declare this URL match or nested layout boundary. */}
        <Route
          path="/careers/:jobId/application/confirmation"
          element={<ApplicationConfirmationPage />}
        />
        {/* Declare this URL match or nested layout boundary. */}
        <Route path="/careers/*" element={<PublicNotFoundPage />} />
        {/* Declare this URL match or nested layout boundary. */}
        <Route element={<ProtectedRoute />}>
          {/* Declare this URL match or nested layout boundary. */}
          <Route element={<WorkspaceLayout />}>
            {/* Declare this URL match or nested layout boundary. */}
            <Route index element={<Navigate to="/dashboard" replace />} />
            {/* Declare this URL match or nested layout boundary. */}
            <Route path="/dashboard" element={<DashboardRoute />} />
            {/* Declare this URL match or nested layout boundary. */}
            <Route path="/jobs" element={<JobsRoute />} />
            <Route path="/applications" element={<ApplicationsPage />} />
            {/* Declare this URL match or nested layout boundary. */}
            <Route path="/jobs/new" element={<NewJobRoute />} />
            <Route path="/jobs/:jobId/edit" element={<EditJobRoute />} />
            {/* Declare this URL match or nested layout boundary. */}
            <Route path="/candidates" element={<CandidatesRoute />} />
            <Route path="/candidates/:candidateId" element={<CandidateDetailPage />} />
            {/* Declare this URL match or nested layout boundary. */}
            <Route path="/screening" element={<ScreeningRankingRoute />} />
            {/* Declare this URL match or nested layout boundary. */}
            <Route
              path="/screening/:candidateId"
              element={<Navigate to="/screening" replace />}
            />
            {/* Declare this URL match or nested layout boundary. */}
            <Route path="/interviews" element={<InterviewsPage />} />
            {/* Declare this URL match or nested layout boundary. */}
            <Route path="/communication" element={<CommunicationRoute />} />
            {/* Declare this URL match or nested layout boundary. */}
            <Route path="/offers/new" element={<OfferGenerationRoute />} />
            <Route path="/offers/:offerId" element={<OfferGenerationRoute />} />
            {/* Declare this URL match or nested layout boundary. */}
            <Route
              path="/onboarding"
              element={<OnboardingPage />}
            />
            {/* Declare this URL match or nested layout boundary. */}
            <Route
              path="/onboarding/:onboardingId"
              element={<OnboardingPage />}
            />
            {/* Declare this URL match or nested layout boundary. */}
            <Route
              path="/employees"
              element={<EmployeeRecordPage />}
            />
            {/* Declare this URL match or nested layout boundary. */}
            <Route
              path="/employees/:employeeId"
              element={<EmployeeRecordPage />}
            />
            {/* Declare this URL match or nested layout boundary. */}
            <Route path="*" element={<WorkspaceNotFoundPage />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}
