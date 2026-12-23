import { Card } from "@/components/ui/card";
import { FeedbackMessage } from "@/components/shared/feedback/feedback-message";
import { Label } from "@/components/ui/label";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { hrRequest } from "@/data/hr-api";
import type { EmployeeRecord } from "@/data/employees-api";
const labels = {
  fullName: "Full name",
  email: "Email",
  phone: "Phone",
  position: "Position",
  department: "Department",
  location: "Location",
  emergencyName: "Emergency contact name",
  emergencyRelationship: "Relationship",
  emergencyPhone: "Emergency contact phone",
};
export function EmployeeEditor({
  employee,
  onSaved,
  editing,
  onEditingChange,
  onBusyChange,
}: {
  employee: EmployeeRecord;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  onSaved: (employee: EmployeeRecord) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = new FormData(event.currentTarget);
    busy.current = true;
    setSaving(true);
    onBusyChange(true);
    setError("");
    try {
      const result = await hrRequest("employees/" + employee.id, {
        method: "PATCH",
        body: JSON.stringify({
          ...Object.fromEntries(
            Object.keys(labels).map((key) => [key, form.get(key)]),
          ),
          expectedVersion: employee.version,
        }),
      });
      onSaved(result.employee);
      onEditingChange(false);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not save employee.",
      );
    } finally {
      busy.current = false;
      setSaving(false);
      onBusyChange(false);
    }
  }
  return (
    <Card asChild className="gap-4 py-0 ring-0">
      <section
        id="employee-editor-panel"
        className="employee-editor rounded-lg border bg-white p-5"
      >
        <h2>Edit Employee Record</h2>
        {error && <FeedbackMessage role="alert">{error}</FeedbackMessage>}
        {editing && (
          <form onSubmit={save}>
            <fieldset disabled={saving} className="mt-4 grid gap-3">
              {(Object.keys(labels) as (keyof typeof labels)[]).map((key) => (
                <Label key={key}>
                  {labels[key]}
                  <Input
                    name={key}
                    type={key === "email" ? "email" : "text"}
                    defaultValue={employee[key]}
                    required={!key.startsWith("emergency")}
                    maxLength={
                      key === "email"
                        ? 254
                        : key === "phone" || key === "emergencyPhone"
                          ? 50
                          : key === "department" ||
                              key === "emergencyRelationship"
                            ? 100
                            : 200
                    }
                  />
                </Label>
              ))}
              <p>
                Fill all emergency contact fields or leave them all empty. Edits
                are recorded when you save.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => onEditingChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit">
                {saving ? "Saving…" : "Save employee"}
              </Button>
            </fieldset>
          </form>
        )}
      </section>
    </Card>
  );
}
