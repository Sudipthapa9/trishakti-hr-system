import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Mail,
  CalendarDays,
  CircleX,
  Send,
  CircleCheck,
  Plus,
} from "lucide-react";
import { templates } from "./templates";
export function MessageTemplates({
  newMessage,
  isSaving,
  loading,
  applicationId,
  current,
  selectedTemplate,
  chooseTemplate,
}: {
  newMessage: () => void;
  isSaving: boolean;
  loading: boolean;
  applicationId: string;
  current: boolean;
  selectedTemplate: keyof typeof templates | null;
  chooseTemplate: (name: keyof typeof templates) => void;
}) {
  return (
    <Card asChild className="gap-0 py-0 ring-0">
      <section className="communication-templates rounded-lg border bg-white">
        <header className="communication-sidebar-heading">
          <h2>Email Templates</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Compose a new message"
            title="New message"
            disabled={isSaving}
            onClick={newMessage}
          >
            <Plus aria-hidden="true" />
          </Button>
        </header>
        <div className="communication-template-list">
          {(Object.keys(templates) as (keyof typeof templates)[]).map(
            (name) => {
              const Icon =
                name === "Interview invitation"
                  ? CalendarDays
                  : name === "Selection notification"
                    ? CircleCheck
                    : name === "Rejection notice"
                      ? CircleX
                      : name === "Offer communication"
                        ? Send
                        : Mail;
              return (
                <Button
                  key={name}
                  type="button"
                  variant="ghost"
                  className="communication-template-button"
                  aria-pressed={selectedTemplate === name}
                  disabled={!applicationId || !!current || isSaving || loading}
                  onClick={() => chooseTemplate(name)}
                >
                  <Icon aria-hidden="true" />
                  {name.replace(/\b\w/g, (letter) => letter.toUpperCase())}
                </Button>
              );
            },
          )}
        </div>
        {!applicationId && (
          <p className="communication-template-hint">
            Select an application to use a template.
          </p>
        )}
      </section>
    </Card>
  );
}
