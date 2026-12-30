import { useLayoutEffect, useRef, useState } from "react";
import { motionProfiles } from "./advisorMotion";
import { mountMotion } from "./advisorMotionPreview";
import "./advisorMotion.css";

// Development only. Keep proposed motion profiles separate from saved
// desktop positions and the installed Advisor until a profile is selected.
export function AdvisorMotionLab() {
  const [choice, select] = useState(1);
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => mountMotion(host.current!, choice).dispose, [choice]);
  return (
    <main style={{ maxWidth: 900, margin: "auto", padding: 16 }}>
      <div ref={host} className="motion-demo">
        <div className="motion-display">
          <canvas aria-hidden="true" />
          <button
            type="button"
            className="motion-handle"
            aria-label="Advisor 원 드래그 또는 동작 재생"
          />
        </div>
        <div className="motion-foot">
          <select
            aria-label="움직임"
            value={choice}
            onChange={(e) => select(+e.currentTarget.value)}
          >
            {motionProfiles.map((p, i) => (
              <option value={i} key={p.name}>
                {i + 1}. {p.name}
              </option>
            ))}
          </select>
          <button type="button" className="motion-slow" aria-pressed="false">
            느리게
          </button>
          <button type="button" className="motion-play">
            급회전
          </button>
          <button type="button" className="motion-dock">
            살짝 밀기
          </button>
          <button type="button" className="motion-peel">
            떼기
          </button>
          <button type="button" className="motion-toss">
            던지기
          </button>
        </div>
      </div>
    </main>
  );
}
