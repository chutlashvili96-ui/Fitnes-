"use client";

import { useId, useState } from "react";
import { bodyPaths } from "@/lib/anatomy/paths";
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

// The same for public/anatomy/front-female.jpg (896×1200).
const femaleFrontHalf: [Region, string][] = [
  ["traps", "380,45 390,97 290,97 330,80 365,55"],
  ["side_delts", "272,100 230,115 200,148 185,190 184,240 192,268 206,245 205,200 218,160 242,128"],
  ["front_delts", "272,100 320,108 280,145 255,180 240,208 215,240 192,268 206,245 205,200 218,160 242,128"],
  ["upper_chest", "320,110 410,112 437,145 437,172 360,165 262,192 285,150"],
  ["mid_chest", "262,192 360,165 437,172 438,240 360,250 280,238 280,210"],
  ["lower_chest", "280,238 360,250 438,240 437,270 410,305 365,328 318,325 292,300 280,262"],
  ["biceps", "245,215 262,225 242,300 232,380 225,430 190,470 176,455 178,350 192,280 215,240"],
  ["triceps", "265,222 278,300 270,370 245,420 228,432 235,380 244,300"],
  ["forearms", "155,430 190,478 220,440 222,500 205,560 170,620 135,680 108,718 64,708 78,640 90,560 115,495"],
  ["obliques", "290,320 360,332 362,450 370,560 385,620 345,590 295,545 292,520 310,470 300,420 285,350"],
  ["quads", "282,565 315,600 332,680 360,710 400,850 420,955 408,1010 405,1060 398,1125 365,1125 345,1095 320,1120 285,1030 250,960 232,825 240,720 258,625"],
  ["adductors", "332,605 385,680 435,775 435,870 422,965 400,850 362,720 334,660"],
  ["calves", "290,1135 312,1150 322,1198 298,1198"],
];
const femaleAbs = "368,370 400,330 448,302 496,330 528,370 528,450 524,500 512,600 497,680 462,765 435,765 400,680 385,600 372,500 365,450";

// And for public/anatomy/back-female.jpg, mirrored at the spine, x=443.
const femaleBackHalf: [Region, string][] = [
  ["traps", "443,60 405,50 385,80 360,110 290,142 350,172 380,240 410,340 441,400"],
  ["rear_delts", "255,135 288,142 315,162 255,245 205,275 190,240 195,190 225,150"],
  ["rhomboids", "315,168 350,172 380,240 400,325 340,280 265,245"],
  ["lats", "265,248 340,280 400,330 438,402 425,455 380,480 320,440 290,360 280,300"],
  ["lower_back", "322,443 380,482 425,458 441,600 395,560 300,545 325,490"],
  ["triceps", "255,252 278,300 262,390 215,455 185,470 178,420 190,340 205,280"],
  ["forearms", "168,432 185,474 222,462 225,500 205,560 170,620 135,680 110,718 66,708 80,630 92,560 115,500 140,460"],
  ["glutes", "305,550 365,565 438,615 440,735 390,772 320,772 280,740 255,715 280,625 290,575"],
  ["hamstrings", "292,776 400,776 418,850 420,950 400,1050 360,1085 330,1060 300,950 298,840"],
  ["adductors", "405,776 438,750 444,850 437,925 422,945 420,850"],
  ["calves", "285,1138 318,1118 350,1175 378,1122 400,1140 398,1198 280,1198"],
];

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

export const frontRegions: Region[] = ["traps", "front_delts", "side_delts", "upper_chest", "mid_chest", "lower_chest", "biceps", "triceps", "forearms", "abs", "obliques", "quads", "adductors", "calves"];
export const backRegions: Region[] = ["traps", "rear_delts", "rhomboids", "lats", "lower_back", "triceps", "forearms", "glutes", "adductors", "hamstrings", "calves"];

const mirror = (points: string, width = 896) => points.split(" ").map((pair) => { const [x, y] = pair.split(",").map(Number); return `${width - x!},${y}`; }).join(" ");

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
  const regionPaths = (parts: Part[], region: Region) => parts.filter((part) => part.region === region).map((part, index) => <path key={index} d={part.d} clipPath={part.clip ? `url(#${clipId}-${part.clip})` : undefined}/>);
  return <div className="muscle-map">
    <div className="map-switch" role="group" aria-label={t("muscle.view")}>{(["front", "back"] as const).map((value) => <button type="button" key={value} className={side === value ? "on" : ""} aria-pressed={side === value} onClick={() => setSide(value)}>{t(`muscle.${value}`)}</button>)}</div>
    <div className="map-stage">
      {side === "front" && (
        <svg viewBox="0 0 896 1200" key="front">
          <image href={female ? "/anatomy/front-female.jpg" : "/anatomy/front.jpg"} width="896" height="1200"/>
          {(female ? femaleFrontHalf : frontHalf).map(([region, points]) => <g key={region} {...attributes(region)}><title>{t(`muscle.${region}`)}</title><polygon points={points}/><polygon points={mirror(points)}/></g>)}
          <g {...attributes("abs")}><title>{t("muscle.abs")}</title><polygon points={female ? femaleAbs : frontAbs}/></g>
        </svg>
      )}
      {side === "back" && female && (
        <svg viewBox="0 0 896 1200" key="female-back">
          <image href="/anatomy/back-female.jpg" width="896" height="1200"/>
          {femaleBackHalf.map(([region, points]) => <g key={region} {...attributes(region)}><title>{t(`muscle.${region}`)}</title><polygon points={points}/><polygon points={mirror(points, 886)}/></g>)}
        </svg>
      )}
      {side === "back" && !female && (
        <svg viewBox={maleBack.viewBox} key="back" className="back-body">
          <defs><clipPath id={`${clipId}-upper`}><rect x={maleBack.x} y="0" width="774" height={maleBack.split}/></clipPath><clipPath id={`${clipId}-lower`}><rect x={maleBack.x} y={maleBack.split} width="774" height={1448 - maleBack.split}/></clipPath></defs>
          {maleBack.outline && <path className="body-outline" d={maleBack.outline}/>}
          {maleBack.decor.map((d, index) => <path key={index} className="body-decor" d={d}/>)}
          {backRegions.map((region) => <g key={region} {...attributes(region)}><title>{t(`muscle.${region}`)}</title>{regionPaths(maleBack.parts, region)}</g>)}
        </svg>
      )}
    </div>
    <div className="map-legend">{(["ready", "partial", "fatigued", "none"] as const).map((status) => <span key={status}><i className={`dot status-${status}`}/>{t(`muscle.status.${status}`)}</span>)}</div>
    <div className="muscle-chips">{list.map((region) => <button type="button" key={region} className={selected === region ? "on" : ""} onClick={() => onSelect(region)}><i className={`dot status-${stats[region].status}`}/>{t(`muscle.${region}`)}</button>)}</div>
  </div>;
}
