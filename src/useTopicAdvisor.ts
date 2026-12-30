import { useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { trackReply, type AdvisorEvent, type AdvisorStream } from "./advisor";
import { invalidateLimits } from "./limitsStore";
import {
  uid,
  patchQuestion,
  studyPrompt,
  inheritedStudy,
  splitStudyReply,
  type Topic,
  type TopicQuestion,
} from "./topics";
import { chatHistory, type ChatTurn } from "./study";

export type TopicChange = (t: Topic) => Topic;
type Task = { id: string; stream?: AdvisorStream; error?: string };
// Lives above navigation. A late answer must never replace newer notes or a different question.
export function useTopicAdvisor(
  change: (topic: string, edit: TopicChange) => void,
) {
  const [jobs, set] = useState<Record<string, Task>>({});
  const running = useRef(new Set<string>());
  function task(topic: string, key: string, editorial = false) {
    const job = jobs[key];
    const update = (v: Task) => set((old) => ({ ...old, [key]: v }));
    return {
      ...job,
      busy: !!job?.id,
      stop: () =>
        invoke("stop_chat", { request: job.id }).catch(() =>
          update({ ...job, error: "중지 요청에 실패했어요." }),
        ),
      run: async (
        question: string,
        history: ChatTurn[],
        complete: (t: Topic, reply: string) => Topic,
        start?: TopicChange,
        inherited: ChatTurn[] = [],
      ) => {
        if (running.current.has(key)) return;
        running.current.add(key);
        const id = uid(),
          timer = trackReply(performance.now());
        if (start) change(topic, start);
        try {
          const stream = new Channel<AdvisorEvent>();
          let active = true;
          stream.onmessage = (event) => {
            if (active)
              update({ id, stream: timer.receive(event, performance.now()) });
          };
          update({ id, stream: timer.snapshot() });
          const answer = await invoke<string>("ask_codex", {
            request: id,
            topicEditor: editorial,
            topicStudy: !editorial,
            question,
            inheritedTurns: inherited.length,
            history: inherited.length
              ? [...inherited, ...history]
                  .filter((turn) => turn.answer)
                  .map(({ question, answer }) => ({ question, answer }))
              : chatHistory(history),
            stream,
          }).finally(() => {
            active = false;
          });
          if (!answer?.trim()) throw Error("받은 답변이 없어요.");
          change(topic, (t) => complete(t, answer));
          update({ id: "" });
        } catch (e) {
          update({ id: "", error: String(e) });
        } finally {
          running.current.delete(key);
          invalidateLimits();
        }
      },
    };
  }
  return task;
}
export type TopicTask = ReturnType<ReturnType<typeof useTopicAdvisor>>;

// Start from an explicit user action, never from mounting or reopening a topic.
export function askStudy(
  job: TopicTask,
  topic: Topic,
  q: TopicQuestion,
  message: string,
) {
  const text = message.trim();
  if (!text || text.length > 3400 || job.busy) return;
  const id = uid();
  void job.run(
    studyPrompt(topic, q, text),
    q.chat ?? [],
    (a, reply) => {
      const latest = a.questions.find((x) => x.id === q.id);
      if (!latest) return a;
      return patchQuestion(a, q.id, {
        chat: [
          ...(latest.chat || []),
          {
            id,
            question: text,
            ...splitStudyReply(reply, text),
            time: Date.now(),
          },
        ],
        message: latest.message === message ? "" : latest.message,
      });
    },
    (a) => patchQuestion(a, q.id, { message }),
    inheritedStudy(topic, q).turns,
  );
}
