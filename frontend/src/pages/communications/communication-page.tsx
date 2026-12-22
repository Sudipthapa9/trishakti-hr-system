import { RecipientPicker } from "@/components/shared/forms/recipient-picker";
import type { Recipient } from "@/data/recipients-api";
import { MessageHistory } from "./message-history";
import { MessageTemplates } from "./message-templates";
import { templates } from "./templates";
import { Card } from "@/components/ui/card";
import { FeedbackMessage } from "@/components/shared/feedback/feedback-message";
import { ConfirmAction } from "@/components/shared/feedback/confirm-action";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import "./communication-page.css";
import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import {
  communicationRequest,
  CommunicationError,
  type MessageRecord,
} from "@/data/communications-api";
import { hrRequest } from "@/data/hr-api";

export function CommunicationPage() {
  const [searchParams] = useSearchParams();
  const [recipient, setRecipient] = useState<Recipient | null>(null);

  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [moreHistory, setMoreHistory] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [current, setCurrent] = useState<MessageRecord | null>(null);
  const applicationId = current?.applicationId ?? recipient?.id ?? "";
  const demoRecipient = /\.invalid$/i.test(current?.recipientEmail ?? recipient?.email ?? "");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<
    keyof typeof templates | null
  >(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const bodyInput = useRef<HTMLTextAreaElement>(null);
  const caretFrame = useRef<number | null>(null);
  function cancelCaretRestore() {
    if (caretFrame.current !== null) cancelAnimationFrame(caretFrame.current);
    caretFrame.current = null;
  }
  useEffect(
    () => () => {
      if (caretFrame.current !== null) cancelAnimationFrame(caretFrame.current);
    },
    [],
  );
  const busy = useRef(false);
  const draftId = useRef<string | null>(null);
  const openedId = useRef<string | null>(searchParams.get("message"));
  const initialMessageLoaded = useRef(false);
  useEffect(() => {
    const id = searchParams.get("application");
    if (!id || current) return;
    const controller = new AbortController();
    void hrRequest(`applications?applicationId=${encodeURIComponent(id)}`, { signal: controller.signal })
      .then((result) => {
        const person = result.applications?.[0] as Recipient | undefined;
        if (controller.signal.aborted || person?.id !== id) return;
        setRecipient(person);
        if (searchParams.get("template") === "acknowledgement") {
          setSelectedTemplate("Application acknowledgement");
          setSubject(`Application acknowledgement — ${person.jobTitle}`);
          setBody(templates["Application acknowledgement"]
            .replaceAll("{{candidate_name}}", person.fullName)
            .replaceAll("{{job_title}}", person.jobTitle));
        }
      })
      .catch(() => { if (!controller.signal.aborted) setError("Could not load the selected application."); });
    return () => controller.abort();
  }, [searchParams, current]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const history = await communicationRequest(
          "communications?page=" + historyPage,
          {
            signal: controller.signal,
          },
        );
        if (!controller.signal.aborted) {
          setMessages(history.messages);
          setMoreHistory(history.hasMore);
          setLoadError(null);
        }
        const id = openedId.current;
        if (id) {
          const saved = await communicationRequest("communications/" + id, {
            signal: controller.signal,
          });
          if (!controller.signal.aborted && openedId.current === id) {
            if (
              !initialMessageLoaded.current &&
              searchParams.get("message") === id
            ) {
              setSubject(saved.message.subject);
              setBody(saved.message.body);

              initialMessageLoaded.current = true;
            }
            setCurrent((previous) => {
              if (!previous && openedId.current === id) return saved.message;
              if (!previous || previous.id !== id) return previous;
              // Keep the original edit version until HR explicitly reloads an editable draft.
              if (
                previous.status === "Sending" ||
                previous.status === "Unknown" ||
                ["Sending", "Unknown", "Accepted"].includes(
                  saved.message.status,
                )
              )
                return saved.message;
              return previous;
            });
          }
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setLoadError(
            error instanceof Error
              ? error.message
              : "Could not load communication.",
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [historyPage, revision, searchParams]);

  function refresh() {
    setLoading(true);
    setRevision((value) => value + 1);
  }
  function newMessage() {
    setConfirmSend(false);
    cancelCaretRestore();
    setSelectedTemplate(null);
    setCurrent(null);
    openedId.current = null;
    draftId.current = null;
    setSubject("");
    setBody("");
    setRecipient(null);

    setError(null);
    setNotice("");
  }
  function open(record: MessageRecord) {
    setConfirmSend(false);
    cancelCaretRestore();
    setSelectedTemplate(null);
    setCurrent(record);
    openedId.current = record.id;
    draftId.current = record.id;
    setRecipient(null);

    setSubject(record.subject);
    setBody(record.body);
    setError(null);
    setNotice("");
  }
  function chooseTemplate(name: keyof typeof templates, target = recipient) {
    if (!target || busy.current || current) return;
    setSelectedTemplate(name);
    draftId.current = null;
    if (name === "Other") {
      setSubject("");
      setBody("");
      return;
    }
    setSubject(name + " — " + target.jobTitle);
    setBody(
      templates[name]
        .replaceAll("{{candidate_name}}", target.fullName)
        .replaceAll("{{job_title}}", target.jobTitle),
    );
  }
  async function save(send: boolean) {
    if (busy.current) return;
    if (send && demoRecipient) {
      setError("Demo email addresses cannot receive messages. Choose a real test recipient.");
      return;
    }
    if (!applicationId || !subject.trim() || !body.trim()) {
      setError("Select an application and complete the subject and message.");
      return;
    }
    busy.current = true;
    setIsSaving(true);
    setError(null);
    setNotice("");
    try {
      let saved = current;
      // A send retry for a saved immutable record must never create another draft.
      if (!saved) {
        draftId.current ??= crypto.randomUUID();
        const data = await communicationRequest("communications", {
          method: "POST",
          body: JSON.stringify({
            id: draftId.current,
            applicationId,
            subject,
            body,
          }),
        });
        saved = data.message as MessageRecord;
      } else if (
        saved.subject !== subject.trim() ||
        saved.body !== body.trim() ||
        (!send && saved.status === "Failed")
      ) {
        const data = await communicationRequest("communications/" + saved.id, {
          method: "PATCH",
          body: JSON.stringify({
            subject,
            body,
            expectedVersion: saved.version,
          }),
        });
        saved = data.message as MessageRecord;
      }
      setCurrent(saved);
      openedId.current = saved.id;
      if (send) {
        setCurrent({ ...saved, status: "Sending" });
        const data = await communicationRequest(
          "communications/" + saved.id + "/send",
          {
            method: "POST",
            body: JSON.stringify({ expectedVersion: saved.version }),
          },
        );
        setCurrent(data.message);
        setNotice("");
      } else {
        setNotice("Message saved.");
      }
      refresh();
    } catch (error) {
      if (error instanceof CommunicationError && error.record)
        setCurrent(error.record);
      setError(
        error instanceof Error
          ? error.message
          : "Could not save or send this message.",
      );
      refresh();
    } finally {
      busy.current = false;
      setIsSaving(false);
    }
  }
  const editable =
    !current ||
    (!current.offerId &&
      !current.interviewId &&
      (current.status === "Draft" || current.status === "Failed"));
  async function checkDelivery(record: MessageRecord) {
    if (busy.current) return;
    busy.current = true;
    setIsSaving(true);
    setError(null);
    try {
      const result = await communicationRequest(
        `communications/${record.id}/delivery`,
        { method: "POST" },
      );
      setMessages((items) => items.map((item) => item.id === record.id ? result.message : item));
      setCurrent((item) => item?.id === record.id ? result.message : item);
      setNotice("");
      refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not check delivery.",
      );
    } finally {
      busy.current = false;
      setIsSaving(false);
    }
  }

  return (
    <div className="page-recruitment-communication-page">
      <div className="page-stack">
        {loadError && (
          <div className="flex justify-end">
            <FeedbackMessage role="alert">{loadError}</FeedbackMessage>
            <Button type="button" size="sm" variant="outline" onClick={refresh}>
              Retry
            </Button>
          </div>
        )}
        {error && <FeedbackMessage role="alert">{error}</FeedbackMessage>}
        {notice && <FeedbackMessage role="status">{notice}</FeedbackMessage>}
        <ConfirmAction
          open={confirmSend}
          onOpenChange={setConfirmSend}
          title="Send this email?"
          description={
            <>
              Send <strong>{subject}</strong> to{" "}
              <strong>
                {current?.recipientEmail ??
                  recipient?.email ??
                  "the selected recipient"}
              </strong>
              ? Check the address and message before continuing.
            </>
          }
          action="Send email"
          onConfirm={() => void save(true)}
        />
        <div className="communication-layout">
          <Card asChild className="gap-0 py-0 ring-0">
            <section className="communication-composer rounded-lg border bg-white">
              <header className="communication-composer-header">
                <h2>Compose Message {current && " / " + (current.status === "Draft" ? "Saved" : current.status)}</h2>
                <div className="communication-composer-actions">
                  <Button
                    type="submit"
                    form="communication-compose-form"
                    size="sm"
                    disabled={isSaving || !editable || demoRecipient}
                  >
                    <Send aria-hidden="true" />
                    {isSaving ? "Sending…" : "Send"}
                  </Button>
                </div>
              </header>
              <form className="communication-compose-form"
                id="communication-compose-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!applicationId) {
                    setError("Select a recipient before sending.");
                    return;
                  }
                  if (!busy.current) setConfirmSend(true);
                }}
              >
                <fieldset
                  disabled={isSaving || !editable}
                  className="communication-fields"
                >
                  <div className="communication-field-row">
                    <Label htmlFor="message-application">To:</Label>
                    <RecipientPicker
                      id="message-application"
                      disabled={!!current}
                      value={
                        current
                          ? {
                              id: current.applicationId,
                              fullName: current.recipientName,
                              email: current.recipientEmail,
                              jobTitle: "",
                            }
                          : recipient
                      }
                      onSelect={(item) => {
                        setRecipient(item);
                        if (selectedTemplate)
                          chooseTemplate(selectedTemplate, item);
                        draftId.current = null;
                      }}
                    />
                  </div>
                  {demoRecipient && !current?.providerMessageId && (
                    <p className="communication-recipient-hint">Demo address · sending is disabled. Choose a real recipient to email.</p>
                  )}
                  <div className="communication-field-row">
                    <Label htmlFor="message-subject">Subject:</Label>
                    <Input
                      id="message-subject"
                      value={subject}
                      maxLength={200}
                      required
                      onChange={(event) => {
                        setSelectedTemplate(null);
                        setSubject(event.target.value);
                        if (!current) draftId.current = null;
                      }}
                    />
                  </div>
                  <div className="communication-editor-toolbar">
                    <Label htmlFor="message-body">Message</Label>
                    <NativeSelect
                      aria-label="Insert variable"
                      defaultValue=""
                      disabled={
                        !applicationId ||
                        !editable ||
                        isSaving ||
                        recipient?.id !== applicationId
                      }
                      onChange={(event) => {
                        const value =
                          event.target.value === "candidate"
                            ? recipient?.fullName
                            : recipient?.jobTitle;
                        if (value) {
                          const input = bodyInput.current;
                          const start = input?.selectionStart ?? body.length;
                          const end = input?.selectionEnd ?? start;
                          const nextBody =
                            body.slice(0, start) + value + body.slice(end);
                          if (nextBody.length <= 10000) {
                            setBody(nextBody);
                            setSelectedTemplate(null);
                            if (!current) draftId.current = null;
                            cancelCaretRestore();
                            caretFrame.current = requestAnimationFrame(() => {
                              caretFrame.current = null;
                              if (
                                !input?.isConnected ||
                                input !== bodyInput.current
                              )
                                return;
                              input.focus();
                              input.setSelectionRange(
                                start + value.length,
                                start + value.length,
                              );
                            });
                          }
                        }
                        event.target.value = "";
                      }}
                    >
                      <option value="" disabled>
                        Insert Variable
                      </option>
                      <option value="candidate">Candidate name</option>
                      <option value="job">Job title</option>
                    </NativeSelect>
                  </div>
                  <Textarea
                    ref={bodyInput}
                    id="message-body"
                    className="communication-body"
                    value={body}
                    maxLength={10000}
                    required
                    onChange={(event) => {
                      setSelectedTemplate(null);
                      setBody(event.target.value);
                      if (!current) draftId.current = null;
                    }}
                  />
                </fieldset>
              </form>
              {current?.offerId && (
                <Link className="underline" to={"/offers/" + current.offerId}>
                  Manage this message from its saved offer
                </Link>
              )}
              {current?.interviewId && (
                <div className="grid gap-3">
                  <Link to="/interviews">View saved interview</Link>
                  <p>
                    This notification uses the saved schedule. Rescheduled or
                    cancelled interviews require a new notification.
                  </p>
                  {["Draft", "Failed"].includes(current.status) && (
                    <ConfirmAction
                      title="Send interview email?"
                      description={<>Send this saved interview notification to <strong>{current.recipientEmail}</strong>?</>}
                      action="Send email"
                      onConfirm={() => void save(true)}
                    >
                      <Button type="button" className="w-fit" disabled={isSaving || demoRecipient}>
                        Send notification
                      </Button>
                    </ConfirmAction>
                  )}
                </div>
              )}
              {current?.lastError && <FeedbackMessage role="alert">{current.lastError}</FeedbackMessage>}
              {current?.status === "Sending" && (
                <p>
                  Send is in progress or needs confirmation. Check Brevo logs
                  before creating another message.
                </p>
              )}
              {current?.status === "Unknown" && (
                <p>
                  The send outcome is uncertain. Check Brevo logs before
                  creating another message.
                </p>
              )}
            </section>
          </Card>
          <aside
            className="communication-sidebar"
            aria-label="Templates and message history"
          >
            <MessageTemplates
              newMessage={newMessage}
              isSaving={isSaving}
              loading={loading}
              applicationId={applicationId}
              current={!!current}
              selectedTemplate={selectedTemplate}
              chooseTemplate={chooseTemplate}
            />
            <MessageHistory
              {...{
                loading,
                loadError,
                messages,
                current,
                isSaving,
                open,
                historyPage,
                moreHistory,
                refresh,
                checkDelivery,
              }}
              onPage={(page) => {
                setLoading(true);
                setHistoryPage(page);
              }}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
