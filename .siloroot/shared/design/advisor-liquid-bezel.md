---
type: design
status: 적용
created: 2026-12-30
related: [shared/ideas/desktop-advisor.md, shared/plans/desktop-advisor-qa.md, shared/issues/advisor-recoil-gap.md, shared/plans/advisor-liquid-qa.md, shared/issues/advisor-sheet-tip.md, shared/issues/advisor-impact-outline.md, shared/issues/advisor-bridge-notch.md, shared/issues/advisor-regrab-pop.md]
---

# Advisor 물방울과 액체 베젤의 접촉

`shared/ideas/desktop-advisor.md`의 물방울을 베젤에서 떼어 낸 액체 한 방울로 본다. 손을 놓은 뒤에도 방울의 속도를 유지하고, 테두리에 닿은 순간부터 그 운동이 주변 수면으로 넘어가게 한다. 마지막에는 잡을 수 있는 56×6px 손잡이만 남는다.

개발용 화면 `?playground&motion`에서 **느리게**를 켜고 **살짝 밀기**와 **던지기**를 차례로 재생한다. 원을 직접 잡아 한 변에 비스듬히 던지면 충돌각에 따른 차이를 볼 수 있다. 네 변은 시안 속 가상 화면이다. Windows 작업 표시줄이 있는 변을 부착 대상에서 제외하는 실사용판의 규칙은 유지한다.

## 사진에서 읽은 순서

첫 사진에서 주목할 부분은 몸통이 둥근 동안 이미 양옆에 얇은 액막이 뻗는 모습이다. 튀는 경우 막 끝이 들리고 작은 방울들이 갈라진다. 비슷한 영상을 분석한 연구에서는 에탄올을 친수성 유리에 떨어뜨렸다. 이 조건의 튐 임계값을 물로 된 베젤에 그대로 쓸 수는 없다. [Flow의 충돌 영상 분석과 실험 조건](https://www.cambridge.org/core/journals/flow/article/morphological-evolution-of-splashing-drop-revealed-by-interpretation-of-explainable-artificial-intelligence/85B74549FB10425EC9C9D2F0C05196C0)

두 번째 사진의 왼쪽 열은 4ms에 넓게 퍼지고 6ms에 양끝이 모이며 10~12ms에 중심이 솟는다. 오른쪽 열에서는 같은 시점에 그 기둥이 보이지 않는다. 사진만으로 기판, 물성, 논문 출처를 특정할 수 없다. 초발수 고체 위에서는 방울이 수축하며 흐름이 모일 때 두 번째 힘의 정점이 관측됐다. 낮은 속도에서도 큰 정점이 생길 수 있다. [초발수 표면의 충돌력 실험](https://pubmed.ncbi.nlm.nih.gov/36112454/)

액체 베젤의 중앙 기둥은 수면 충돌 연구를 따로 참고했다. 깊은 수면에서는 충돌로 생긴 공동이 닫히는 방식에 따라 액막과 분출의 형태가 달라진다. 서로 섞이지 않는 두 액체의 실험에서도 공동 바닥의 작은 함몰이 좁아지며 가는 물기둥이 솟았다. 두 실험은 서로 조건이 다르므로 순서와 윤곽을 참고했다. [깊은 액체층 충돌 연구](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/analysis-of-highspeed-drop-impact-onto-deep-liquid-pool/EA1176C1DB539BBAB00F3EDA2FF151B9) · [Yang 등의 공동 붕괴 실험](https://arxiv.org/abs/2002.04942)

## 어떤 값을 움직임에 쓰는가

| 현상 | 연구에서 확인한 점 | 시안의 선택 |
| --- | --- | --- |
| 비스듬한 충돌 | 수면을 누르는 속도와 옆으로 가는 속도가 공동의 깊이와 이동에 각각 영향을 준다. [Gielen 등의 실험](https://arxiv.org/pdf/1611.05670) · [Reijers 등의 수치해석](https://arxiv.org/abs/1903.08978) | 법선 속도로 눌림과 막의 크기를 정한다. 접선 속도로 진행 방향의 파도를 키우고 부착 지점을 미끄러뜨린다. |
| 충격과 파동 | 물방울이 만든 고리파의 진폭은 충돌 운동량과 관련된다. [물방울이 만드는 중력·모세관파](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/abs/gravitycapillary-rings-generated-by-water-drops/329DFD5008A3D8E83EB4D01FAC19ED51) | 방울 질량을 고정한다. 느린 접촉에도 작은 파동을 주되 높은 속도에서는 크기를 제한한다. |
| 잔물결 | 파장마다 진행 속도가 다르고 약한 점성에서는 짧은 파장이 더 빨리 감쇠한다. [Armaroli 등 식 4](https://arxiv.org/pdf/1805.06777) | 둘레 전체에서 파장별 위상과 감쇠를 계산한다. 모서리를 지나거나 두 파동이 겹쳐도 앞 파동을 지우지 않는다. |
| 붙기와 떼기 | 액체 다리의 성장률은 접촉 형상에 좌우된다. 끊어질 때의 목 반경도 지배적인 힘에 따라 달라진다. [Eddi 등의 병합 실험](https://arxiv.org/pdf/1307.7475) · [Li와 Sprittles의 액체 다리 파단 연구](https://arxiv.org/pdf/1604.03440) | 구형에 가까운 병합에서 초기 폭이 시간의 제곱근에 따라 커지는 특징을 적용한다. 끝까지 당길 때는 관성·표면장력 영역의 2/3승을 남은 당김 거리에 적용한다. |
| 튕김과 흡수 | 얇은 공기층과 액체막의 점성, 두께가 반발과 병합을 바꾼다. [점성 액체막 위의 충돌 실험](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/drop-impact-on-viscous-liquid-films/CDA438DCB4CB659622C008E50A57A88E) | 정면으로 던지면 강해도 붙고, 옆으로 빠르게 스칠 때만 튕길 수 있게 한다. 이는 사용자가 붙일 위치를 예측하도록 정한 조작 규칙이다. |

## 화면에서 조정한 수치

- 실제 충돌을 비교할 때는 밀도 ρ, 지름 D, 법선 속도 U, 표면장력 σ, 점성계수 μ로부터 웨버수 `We = ρDU²/σ`와 오네조르게수 `Oh = μ/√(ρσD)`를 구할 수 있다. 화면에서 지름 54px에 대응하는 실제 길이와 액체의 물성은 정하지 않았다. 실험의 시간과 임계 속도를 환산하지 않았다.
- `src/liquidBezel.ts`는 네 변을 한 줄로 이어 주기적인 파동을 계산한다. 각 파수 k에 화면용 계수를 넣어 `ω² = 1420k + 1550000k³`로 진행시키고 진폭에 `exp(−(1.85 + 2·115k²)Δt)`를 곱한다. 네 변에 같은 복원력을 적용하며 파장이 긴 물결도 잦아들도록 감쇠를 더한다. 평균 높이 성분을 제외하지만 최종 그림의 액체 부피 보존을 보장하지는 않는다.
- `src/liquidBezel.ts`에서 들린 막을 곡선으로 그리고 분리된 방울의 위치와 속도를 각각 계산함
- 느리게 재생할 때는 시간 진행률을 42%로 낮춤

## 접촉과 분리의 세부 동작

| 순간 | 화면 동작 |
| --- | --- |
| 처음 닿을 때 | 지름 54px인 머리의 크기를 유지하고, 표면과 이어지는 목만 먼저 넓힘 |
| 강하게 던질 때 | 법선 속도 320px/s부터 얇은 막이 들림. 양쪽 막의 길이와 말리는 방향은 남은 거리와 접선 속도에 따라 조정함. 막 끝은 두 옆선을 반원으로 잇고 몸통은 각 지점의 수면을 따라 펼쳤다가 줄임 |
| 다시 누를 때 | 깊게 눌린 원은 목과 몸통을 하나의 완만한 곡선으로 이음. 충돌 직후에는 남은 몸통을 유지하고, 손이 움직인 거리만큼 줄임 |
| 물기둥이 솟을 때 | 충돌 약 128ms 뒤부터 솟음. 충분히 강한 정면 충돌에서는 238ms에 끝 방울이 분리됨 |
| 작은 방울이 돌아올 때 | 분리된 지점의 위치와 속도로 이동함. 방울 아래쪽이 움직이는 수면에 닿을 때 한 번만 작은 파문을 만듦 |
| 가장자리를 따라 밀 때 | 원을 잡은 쪽이 먼저 움직이고 베젤과 이어진 부분이 최대 15px 뒤따름. 손을 놓으면 남은 속도에 따라 미끄러지며 멈춤 |
| 떼어 낼 때 | 목이 끊어진 뒤 원 쪽 꼬리는 72ms 동안, 베젤 쪽 끝은 84ms 동안 각각 짧아짐 |
| 다시 재생할 때 | `src/advisorMotionPreview.ts`에서 현재 위치부터 잡아당김. 이미 흩어진 작은 방울과 남은 파동은 유지함 |

## Windows의 손잡이

- v0.25.0부터 `src/advisorLiquid.ts`가 시안과 실행판의 관성, 분리, 충돌, 재접촉 계산을 맡음. `src/desktopLiquid.ts`는 물방울 설정을 사용하고 작업표시줄이 있는 변을 제외함
- 4px 미만의 움직임은 클릭으로 둠. 붙어 있는 쪽에서 68px 당기면 분리되고 유효한 변의 57px 안으로 끌면 다시 붙음. 놓기 직전 78ms의 좌표에 최근 표본일수록 큰 가중치를 줌. 75ms 이상 멈추고 놓으면 던지지 않음
- 손을 놓은 뒤에는 27px 반지름이 경계에 닿을 때 충돌을 계산함. 작업표시줄 쪽에서는 반사만 일어나고 물결이나 손잡이가 생기지 않음. 모서리에서는 메뉴가 들어갈 공간을 확보함
- 정지한 손잡이와 원은 물리 픽셀마다 16×16개 표본을 합침. 이동 중에는 원과 충돌 지점 주변만 2~3배 캔버스에 그림. 마우스를 놓으면 현재와 직전 프레임의 불투명 영역을 덮는 사각형을 최대 60개로 묶고 손잡이 영역을 추가함. 애니메이션이 끝나면 손잡이 또는 원의 위치를 저장하고 정지 영역으로 되돌림

## 확인 범위

- `shared/plans/advisor-liquid-qa.md`에 다섯 증상의 수정 전후를 기록함. 액막 끝은 `shared/issues/advisor-sheet-tip.md`, 몸통 단면과 가로선은 `shared/issues/advisor-impact-outline.md`에서 다룸
- 눌렀을 때의 홈은 `shared/issues/advisor-bridge-notch.md`, 다시 잡은 순간의 몸통 사라짐은 `shared/issues/advisor-regrab-pop.md`에 기록함
- **떼기**로 오른쪽 베젤에서 비스듬히 당기는 동작을 재생함. 반동 연결부의 틈을 수정한 내용과 검사 결과는 `shared/issues/advisor-recoil-gap.md`에 기록함

- `tests/advisorMotion.test.mjs`에서 머리 크기 유지와 꼬리 수축을 검사함
- `tests/liquidBezel.test.mjs`에서 네 변의 파동과 모서리 전파, 작은 방울의 분리와 재접촉, 30Hz와 144Hz에서의 착지 차이를 검사함
- 브라우저에서 네 변에 붙였다 떼기, 반복 재생, 좁은 너비에서의 손잡이 복귀를 확인함
- `tests/advisorDesktopMotion.test.mjs`에서 네 방향의 비행과 부착, 작업표시줄 반사, 멈춰 놓기와 다시 잡기를 검사함. Windows 실행 파일 측정값은 `shared/plans/desktop-advisor-qa.md`에 기록함
