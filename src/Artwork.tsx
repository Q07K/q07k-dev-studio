import { useEffect, useRef } from "react";
import { CodeXml } from "lucide-react";

export function Artwork() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const theme = matchMedia("(prefers-color-scheme: dark)");
    const paint = () => render(context, theme.matches);
    paint();
    theme.addEventListener("change", paint);
    return () => theme.removeEventListener("change", paint);
  }, []);
  return (
    <div className="art" aria-hidden="true">
      <canvas ref={canvas} width="1020" height="720" />
      <CodeXml />
    </div>
  );
}
type Point = [number, number];
function render(ctx: CanvasRenderingContext2D, dark: boolean) {
  ctx.setTransform(3, 0, 0, 3, 0, 0);
  ctx.clearRect(0, 0, 340, 240);

  const p = (a: string, b: string) => (dark ? b : a);
  const line = p("#db976c", "#b57658");
  function path(points: Point[], r: number) {
    ctx.beginPath();
    const last = points[points.length - 1],
      first = points[0];
    ctx.moveTo((first[0] + last[0]) / 2, (first[1] + last[1]) / 2);
    points.forEach(([x, y], i) => {
      const n = points[(i + 1) % points.length];
      ctx.arcTo(x, y, n[0], n[1], r);
    });
    ctx.closePath();
  }
  function gradient(
    x: number,
    y: number,
    w: number,
    h: number,
    colors: string[],
  ) {
    const g = ctx.createLinearGradient(x, y, w, h);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    return g;
  }
  function dot(x: number, y: number, r: number, c: string, outline?: string) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = c;
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  function link(points: Point[], c: string, dash = false) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    points.slice(1).forEach((pt) => ctx.lineTo(...pt));
    ctx.lineWidth = 1.2;
    ctx.lineJoin = "round";
    ctx.setLineDash(dash ? [3, 4] : []);
    ctx.strokeStyle = c;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const edge = p("#f1c294", "#865945");
  link(
    [
      [9, 138],
      [132, 67],
      [217, 67],
      [304, 117],
    ],
    edge,
    true,
  );
  link(
    [
      [52, 89],
      [236, 195],
      [326, 143],
    ],
    edge,
    true,
  );
  link(
    [
      [74, 181],
      [193, 112],
      [315, 182],
    ],
    edge,
    true,
  );
  link(
    [
      [70, 54],
      [70, 88],
      [129, 122],
    ],
    line,
  );
  link(
    [
      [168, 165],
      [103, 202],
      [44, 168],
    ],
    line,
  );
  link(
    [
      [214, 146],
      [279, 109],
      [279, 63],
    ],
    line,
  );
  link(
    [
      [199, 135],
      [276, 180],
      [313, 159],
    ],
    line,
  );
  link(
    [
      [119, 135],
      [65, 104],
      [29, 125],
    ],
    line,
  );
  link(
    [
      [230, 106],
      [288, 139],
      [323, 119],
    ],
    line,
  );
  link(
    [
      [158, 89],
      [215, 56],
      [215, 24],
    ],
    line,
    true,
  );
  const ring = p("#fff7ee", "#392422");
  [
    [70, 88],
    [215, 24],
    [103, 202],
    [29, 125],
    [313, 159],
    [323, 119],
    [279, 109],
  ].forEach(([x, y]) => dot(x, y, 3.5, p("#d5824b", "#e69763"), ring));
  function layer(
    x: number,
    y: number,
    w: number,
    h: number,
    thick: number,
    top: string[],
    side: string[],
    stroke: string,
    lights = false,
    shade = false,
  ) {
    const shape = (dy: number): Point[] => [
      [x, y - h + dy],
      [x + w, y + dy],
      [x, y + h + dy],
      [x - w, y + dy],
    ];
    const radius = w * 0.085;
    if (shade) {
      ctx.save();
      ctx.shadowColor = p("#a5521d44", "#2a1411aa");
      ctx.shadowBlur = w * 0.65;
      ctx.shadowOffsetY = w * 0.37;
      path(shape(thick), radius);
      ctx.fillStyle = side[1];
      ctx.fill();
      ctx.restore();
    }
    const sides = gradient(x - w, y, x + w, y, side);
    for (let a = thick; a >= 0; a -= 0.5) {
      path(shape(a), radius);
      ctx.fillStyle = sides;
      ctx.fill();
    }
    path(shape(0), radius);
    ctx.fillStyle = gradient(x - w * 0.45, y - h, x + w * 0.55, y + h, top);
    ctx.fill();
    ctx.lineWidth = 0.95;
    ctx.strokeStyle = stroke;
    ctx.stroke();
    if (lights) {
      for (let j = 0; j < 3; j++)
        dot(
          x + w * 0.58 + j * 6,
          y + h * 0.42 + thick * 0.47 - j * 3.45,
          1.5,
          j === 0 ? "#fbef9b" : "#ffd3a6",
        );
      link(
        [
          [x - w * 0.69, y + h * 0.31 + thick * 0.46],
          [x - w * 0.49, y + h * 0.51 + thick * 0.46],
        ],
        "#ffe4c7",
      );
    }
  }
  const sides = ["#f0925d", "#e3723d", "#d35526", "#b74823", "#db713d"];
  const ice = [
    p("#ffe1c9", "#d99a77"),
    p("#f9ccad", "#bd7954"),
    p("#edb48c", "#ae6846"),
    p("#dc9e77", "#915438"),
    p("#f6c69f", "#c4896d"),
  ];
  const topIce = [
    p("#ffffff", "#79503e"),
    p("#fff9ef", "#6a4636"),
    p("#ffe5c9", "#543226"),
  ];
  layer(
    170,
    151,
    86,
    49,
    15,
    ["#ffbd77", "#ffa567", "#ef8546"],
    sides,
    "#ffd2b4",
    true,
    true,
  );
  layer(
    170,
    126,
    86,
    49,
    11,
    topIce,
    ice,
    p("#fffdf0", "#e4ab7a"),
    false,
    true,
  );
  layer(
    170,
    103,
    86,
    49,
    13,
    ["#ffcf9b", "#ffba79", "#f79453"],
    sides,
    "#ffd8af",
    true,
    true,
  );
  layer(170, 78, 86, 49, 12, topIce, ice, p("#ffffff", "#e8ac80"), false, true);
  path(
    [
      [170, 34],
      [248, 78],
      [170, 122],
      [92, 78],
    ],
    6,
  );
  ctx.strokeStyle = p("#f5cdaa", "#a56b4c");
  ctx.stroke();
  layer(
    70,
    50,
    14,
    8,
    15,
    ["#ffcb89", "#f59954"],
    sides,
    "#ffd098",
    false,
    true,
  );
  layer(279, 56, 19, 11, 21, topIce, ice, p("#fff", "#f2b583"), false, true);
  layer(44, 155, 19, 11, 21, topIce, ice, p("#fff", "#f2b583"), false, true);
  layer(
    276,
    170,
    15,
    9,
    17,
    ["#ffcd96", "#ffa05c"],
    sides,
    "#ffd5a9",
    false,
    true,
  );
}
