import { DetailList } from "@/components/shared/data-display/detail-list";
import type { ApplicationRecord } from "@/data/applications-api";
import { screeningScoreText } from "@/components/shared/data-display/screening-score-text";
import { ApplicationStageControl } from "@/pages/candidates/application-stage-control";
import type { ApplicationStage } from "@/data/application-stages";

export function ApplicationDetails({
  application,
  onStageSaved,
}: {
  application: ApplicationRecord;
  onStageSaved: (stage: ApplicationStage) => void;
}) {
  return (
    <div className="application-detail-content">
      <DetailList
        items={[
          ["Name", application.fullName],
          ["Email", application.email],
          ["Phone", application.phone],
          ["CV screening", screeningScoreText(application.screeningScore, application.screenedAt, application.screeningStale)],
          [
            "Submitted (Nepal)",
            new Date(application.createdAt).toLocaleString("en-GB", {
              timeZone: "Asia/Kathmandu",
            }),
          ],
          ["Application reference", `TSH-${application.id}`],
        ]}
      />
      {["Review", "Screening", "Shortlisted", "Interview"].includes(application.stage) && (
        <div className="application-decision-actions">
          <ApplicationStageControl id={application.id} stage={application.stage} onSaved={onStageSaved} />
        </div>
      )}
    </div>
  );
}
