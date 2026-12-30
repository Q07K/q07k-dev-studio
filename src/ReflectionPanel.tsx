import type { ChatTurn, Study } from "./study";
import { Button } from "./ui";
import { claimText, reflectionPatch } from "./reflection";
import "./reflection.css";

export function Comparison({ turn }: { turn: ChatTurn }) {
  return (
    <div className="comparison">
      <div>
        <small>처음 한 말</small>
        <p>{claimText(turn)}</p>
      </div>
      {turn.reflection?.text && (
        <div>
          <small>다시 쓴 설명</small>
          <p>{turn.reflection.text}</p>
        </div>
      )}
    </div>
  );
}

export function Reflection({
  turn,
  study,
  save,
  insert,
  finish,
}: {
  turn: ChatTurn;
  study: Study;
  save: (patch: Partial<Study>) => void;
  insert: (text: string) => void;
  finish: () => void;
}) {
  const { text, draft } = turn.reflection ?? {};
  const writing = draft !== undefined || !text;
  const value = draft ?? "";
  return (
    <section className="reflection" aria-label="내 설명 비교">
      <Comparison turn={turn} />
      {writing && (
        <>
          <label>
            지금은 어떻게 설명할래요?
            <textarea
              className="field"
              rows={3}
              placeholder="생각이 같아도 좋아요. 확인한 근거나 조건을 내 말로 남겨요."
              value={value}
              onChange={(e) =>
                save(reflectionPatch(study, turn, e.target.value))
              }
            />
          </label>
          <small>비공개 · 성장 기록에 남아요. 원고는 그대로예요.</small>
        </>
      )}
      <div className="reflectionActions">
        {writing ? (
          <>
            <Button
              size="sm"
              variant="primary"
              disabled={!value.trim()}
              onClick={() => save(reflectionPatch(study, turn, value, true))}
            >
              내 설명 남기기
            </Button>
            {text && (
              <Button
                size="sm"
                onClick={() =>
                  save({
                    chat: study.chat?.map((t) =>
                      t.id === turn.id
                        ? {
                            ...t,
                            reflection: { ...t.reflection, draft: undefined },
                          }
                        : t,
                    ),
                  })
                }
              >
                편집 취소
              </Button>
            )}
          </>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={() => insert(text)}>
              내 설명을 원고에 넣기
            </Button>
            <Button
              size="sm"
              onClick={() => save(reflectionPatch(study, turn, text))}
            >
              다시 쓰기
            </Button>
          </>
        )}
        <Button
          size="sm"
          variant={writing ? "outline" : "primary"}
          onClick={finish}
        >
          오늘은 여기까지
        </Button>
      </div>
    </section>
  );
}
