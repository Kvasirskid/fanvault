/**
 * 64-bit average hash (aHash) computed in the browser from the selected file.
 * Classical perceptual hashing — no model, no generation. Used to detect duplicate
 * uploads and to compare a locker deposit against its approved reference photo.
 */
export async function computeAHash(file) {
  const bitmap = await loadBitmap(file);
  if (!bitmap) return null;

  const size = 8;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const grey = [];
  for (let i = 0; i < data.length; i += 4) {
    grey.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }
  const mean = grey.reduce((sum, value) => sum + value, 0) / grey.length;

  let bits = "";
  for (const value of grey) bits += value >= mean ? "1" : "0";

  let hex = "";
  for (let i = 0; i < bits.length; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

function loadBitmap(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/** Downscale an image in the browser before upload to keep payloads small on mobile data. */
export async function compressImage(file, maxSize = 1400, quality = 0.82) {
  const bitmap = await loadBitmap(file);
  if (!bitmap) return file;
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) return file;
  return new File([blob], (file.name || "photo").replace(/\.\w+$/, "") + ".jpg", {
    type: "image/jpeg",
  });
}