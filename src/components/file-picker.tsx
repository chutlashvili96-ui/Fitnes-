"use client";

import { useState } from "react";
import { Camera, ImagePlus } from "lucide-react";

/** A native file input behind a styled card: the input stays focusable and keeps form validation. */
export function FilePicker({ title, hint, icon = "image", onFile, ...input }: { title: string; hint?: string; icon?: "camera" | "image"; onFile?: (file: File | null) => void } & Pick<React.InputHTMLAttributes<HTMLInputElement>, "name" | "accept" | "capture" | "required">) {
  const [fileName, setFileName] = useState("");
  const Icon = icon === "camera" ? Camera : ImagePlus;
  return <label className={fileName ? "file-card filled" : "file-card"}>
    <Icon size={22} strokeWidth={1.7}/>
    <b>{title}</b>
    {(fileName || hint) && <small>{fileName || hint}</small>}
    <input type="file" {...input} onChange={(event) => { const file = event.target.files?.[0] ?? null; setFileName(file?.name ?? ""); onFile?.(file); }}/>
  </label>;
}
