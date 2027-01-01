"use client";

import { useId, useState } from "react";
import { bodyPaths } from "@/lib/anatomy/paths";
import { femalePaths } from "@/lib/anatomy/paths-female";
import type { MuscleStat } from "@/lib/coach-engine";
import type { Region } from "@/lib/muscles";

// Hand-traced regions over public/anatomy/front.jpg (896×1200), left side of the picture; mirrored at x=448.
const frontHalf: [Region, string][] = [
  ["traps", "300,146 345,116 386,96 396,152 340,160"],
  ["side_delts", "190,226 206,186 240,158 230,200 222,260 215,310 192,325 184,270"],
  ["front_delts", "240,158 285,150 325,163 285,195 258,235 245,280 215,305 222,250 228,200"],
  ["upper_chest", "325,165 375,162 425,175 438,200 440,228 350,216 262,236 285,195"],
  ["mid_chest", "262,236 350,216 440,228 440,280 360,286 250,270"],
  ["lower_chest", "250,270 360,286 440,280 437,320 420,338 375,352 340,356 305,345 268,305"],
  ["biceps", "215,305 245,282 262,310 262,380 245,430 215,484 195,478 180,435 184,380 195,330"],
  ["triceps", "246,283 278,305 272,390 245,432 263,380 263,312"],
  ["forearms", "180,438 215,486 240,455 235,500 215,560 185,640 165,700 118,700 122,600 136,500 152,450"],
  ["obliques", "285,352 340,358 363,357 357,420 362,500 370,580 385,648 330,640 300,605 295,550 300,470 290,400"],
  ["quads", "300,720 322,686 336,720 355,800 372,880 362,950 345,1000 340,1060 352,1095 300,1095 280,1030 262,940 255,860 265,780 284,735"],
  ["adductors", "336,690 386,690 430,770 432,830 425,900 405,962 396,1005 374,880 356,800"],
  ["calves", "284,1108 352,1108 384,1150 374,1200 296,1200"],
];
const frontAbs = "363,357 420,340 448,333 476,340 533,357 539,420 536,500 526,580 510,650 490,720 466,765 431,765 406,720 386,650 370,580 362,500 357,420";

type Part = { region: Region; d: string; clip?: "upper" | "middle" | "lower" };
const largest = (d: string) => (d.match(/-?\d*\.?\d+/g) ?? []).length;

// Back view of either figure. `split` is the height where the trapezius outline turns into the rhomboids.
function backParts(back: Record<string, string[]>): Part[] {
  // The two longest upper-back outlines are the lats; the rest sit between the shoulder blades.
  const upperBack = [...(back["upper-back"] ?? [])].sort((a, b) => largest(b) - largest(a));
  const lats = [upperBack[0], upperBack[1]].filter(Boolean) as string[];
  return [
    ...(back.trapezius ?? []).flatMap((d): Part[] => [{ region: "traps", d, clip: "upper" }, { region: "rhomboids", d, clip: "lower" }]),
    ...upperBack.map((d): Part => ({ region: lats.includes(d) ? "lats" : "rhomboids", d })),
    ...([["deltoids", "rear_delts"], ["triceps", "triceps"], ["forearm", "forearms"], ["lower-back", "lower_back"], ["gluteal", "glutes"], ["hamstring", "hamstrings"], ["adductors", "adductors"], ["calves", "calves"]] as const)
      .flatMap(([slug, region]) => (back[slug] ?? []).map((d): Part => ({ region, d }))),
  ];
}
const decorOf = (side: Record<string, string[]>, slugs: string[]) => slugs.flatMap((slug) => side[slug] ?? []);
const backDecorSlugs = ["neck", "head", "hair", "hands", "feet", "ankles", "knees", "obliques"];

const maleBack = { viewBox: "724 0 724 1448", x: 724, split: 392, parts: backParts(bodyPaths.back), decor: decorOf(bodyPaths.back, backDecorSlugs), outline: bodyPaths.outline.back };
const femaleBack = { viewBox: "756 0 774 1448", x: 756, split: 345, parts: backParts(femalePaths.back), decor: decorOf(femalePaths.back, backDecorSlugs), outline: "" };

// The female figure is drawn from outlines on both sides; the chest is cut into three height bands.
const ff = femalePaths.front;
const femaleFrontParts: Part[] = [
  ...(ff.chest ?? []).flatMap((d): Part[] => [{ region: "upper_chest", d, clip: "upper" }, { region: "mid_chest", d, clip: "middle" }, { region: "lower_chest", d, clip: "lower" }]),
  // Each shoulder has an outer piece (side) listed before its front piece.
  ...(ff.deltoids ?? []).map((d, index): Part => ({ region: index % 2 === 0 ? "side_delts" : "front_delts", d })),
  ...([["trapezius", "traps"], ["biceps", "biceps"], ["triceps", "triceps"], ["forearm", "forearms"], ["abs", "abs"], ["obliques", "obliques"], ["quadriceps", "quads"], ["adductors", "adductors"], ["calves", "calves"]] as const)
    .flatMap(([slug, region]) => (ff[slug] ?? []).map((d): Part => ({ region, d }))),
];
const femaleFront = { viewBox: "-50 -40 734 1538", parts: femaleFrontParts, decor: decorOf(ff, ["neck", "head", "hair", "hands", "knees", "tibialis", "ankles", "feet"]) };

/** A still female figure (front), used where the male render would otherwise appear. */
export function FemaleFigure() {
  return <svg viewBox={femaleFront.viewBox} className="back-body female-figure" aria-hidden="true">
    {femaleFront.decor.map((d, index) => <path key={`d${index}`} className="body-decor" d={d}/>)}
    {femaleFront.parts.filter((part) => !part.clip || part.clip === "upper").map((part, index) => <g className="muscle" key={index}><path d={part.d}/></g>)}
  </svg>;
}

export const frontRegions: Region[] = ["traps", "front_delts", "side_delts", "upper_chest", "mid_chest", "lower_chest", "biceps", "triceps", "forearms", "abs", "obliques", "quads", "adductors", "calves"];
export const backRegions: Region[] = ["traps", "rear_delts", "rhomboids", "lats", "lower_back", "triceps", "forearms", "glutes", "adductors", "hamstrings", "calves"];

const mirror = (points: string) => points.split(" ").map((pair) => { const [x, y] = pair.split(",").map(Number); return `${896 - x!},${y}`; }).join(" ");

export function MuscleMap({ female = false, stats, selected, onSelect, t }: { female?: boolean; stats: Record<Region, MuscleStat>; selected: Region | null; onSelect: (region: Region) => void; t: (key: string) => string }) {
  const [side, setSide] = useState<"front" | "back">(selected && !frontRegions.includes(selected) ? "back" : "front");
  const clipId = useId();
  const attributes = (region: Region) => ({
    className: `muscle status-${stats[region].status} ${selected === region ? "selected" : ""}`,
    "data-region": region,
    role: "button", tabIndex: 0, "aria-pressed": selected === region,
    "aria-label": `${t(`muscle.${region}`)}: ${t(`muscle.status.${stats[region].status}`)}`,
    onClick: () => onSelect(region),
    onKeyDown: (event: React.KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(region); } },
  });
  const list = side === "front" ? frontRegions : backRegions;
  const back = female ? femaleBack : maleBack;
  const regionPaths = (parts: Part[], region: Region) => parts.filter((part) => part.region === region).map((part, index) => <path key={index} d={part.d} clipPath={part.clip ? `url(#${clipId}-${part.clip})` : undefined}/>);
  return <div className="muscle-map">
    <div className="map-switch" role="group" aria-label={t("muscle.view")}>{(["front", "back"] as const).map((value) => <button type="button" key={value} className={side === value ? "on" : ""} aria-pressed={side === value} onClick={() => setSide(value)}>{t(`muscle.${value}`)}</button>)}</div>
    <div className="map-stage">
      {side === "front" && !female && (
        <svg viewBox="0 0 896 1200" key="front">
          <image href="/anatomy/front.jpg" width="896" height="1200"/>
          {frontHalf.map(([region, points]) => <g key={region} {...attributes(region)}><title>{t(`muscle.${region}`)}</title><polygon points={points}/><polygon points={mirror(points)}/></g>)}
          <g {...attributes("abs")}><title>{t("muscle.abs")}</title><polygon points={frontAbs}/></g>
        </svg>
      )}
      {side === "front" && female && (
        <svg viewBox={femaleFront.viewBox} key="female-front" className="back-body">
          <defs><clipPath id={`${clipId}-upper`}><rect x="0" y="0" width="640" height="355"/></clipPath><clipPath id={`${clipId}-middle`}><rect x="0" y="355" width="640" height="37"/></clipPath><clipPath id={`${clipId}-lower`}><rect x="0" y="392" width="640" height="1100"/></clipPath></defs>
          {femaleFront.decor.map((d, index) => <path key={index} className="body-decor" d={d}/>)}
          {frontRegions.map((region) => <g key={region} {...attributes(region)}><title>{t(`muscle.${region}`)}</title>{regionPaths(femaleFront.parts, region)}</g>)}
        </svg>
      )}
      {side === "back" && (
        <svg viewBox={back.viewBox} key="back" className="back-body">
          <defs><clipPath id={`${clipId}-upper`}><rect x={back.x} y="0" width="774" height={back.split}/></clipPath><clipPath id={`${clipId}-lower`}><rect x={back.x} y={back.split} width="774" height={1448 - back.split}/></clipPath></defs>
          {back.outline && <path className="body-outline" d={back.outline}/>}
          {back.decor.map((d, index) => <path key={index} className="body-decor" d={d}/>)}
          {backRegions.map((region) => <g key={region} {...attributes(region)}><title>{t(`muscle.${region}`)}</title>{regionPaths(back.parts, region)}</g>)}
        </svg>
      )}
    </div>
    <div className="map-legend">{(["ready", "partial", "fatigued", "none"] as const).map((status) => <span key={status}><i className={`dot status-${status}`}/>{t(`muscle.status.${status}`)}</span>)}</div>
    <div className="muscle-chips">{list.map((region) => <button type="button" key={region} className={selected === region ? "on" : ""} onClick={() => onSelect(region)}><i className={`dot status-${stats[region].status}`}/>{t(`muscle.${region}`)}</button>)}</div>
  </div>;
}
