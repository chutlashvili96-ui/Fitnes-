/**
 * Phone photos are several megabytes: slow to upload and over the serverless request limit (4.5 MB).
 * Re-encode them as a JPEG no larger than `maxSide` before sending. Returns base64 without the data: prefix.
 */
export async function shrinkImage(file: File, maxSide = 1280, quality = 0.8): Promise<{ mimeType: "image/jpeg"; data: string }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
    if (!data) throw new Error("The photo could not be prepared.");
    return { mimeType: "image/jpeg", data };
  } finally {
    URL.revokeObjectURL(url);
  }
}
