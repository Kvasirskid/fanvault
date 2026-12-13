import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CameraOff, ImageUp } from "lucide-react";

/**
 * Reads a QR code from the device camera or an uploaded image.
 * A decoded QR is only a candidate ticket identifier — validity is decided server-side.
 */
export default function QrScanner({ onResult }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const frameRef = useRef(0);
  const streamRef = useRef(null);
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");

  const stop = () => {
    cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setState("idle");
  };

  useEffect(() => () => stop(), []);

  const start = async () => {
    setError("");
    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      setState("scanning");

      const tick = () => {
        const canvas = canvasRef.current;
        if (video.readyState >= 2) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const context = canvas.getContext("2d");
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const image = context.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQR(image.data, image.width, image.height, {
            inversionAttempts: "attemptBoth",
          });
          if (found?.data) {
            stop();
            onResult(found.data);
            return;
          }
        }
        frameRef.current = requestAnimationFrame(tick);
      };
      frameRef.current = requestAnimationFrame(tick);
    } catch (err) {
      setError(err.message || "Camera unavailable — enter the code manually.");
      setState("error");
    }
  };

  const decodeFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        canvas.width = img.width;
        canvas.height = img.height;
        const context = canvas.getContext("2d");
        context.drawImage(img, 0, 0);
        const image = context.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(image.data, image.width, image.height, {
          inversionAttempts: "attemptBoth",
        });
        if (found?.data) onResult(found.data);
        else setError("No QR code found in that image. Enter the code manually.");
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="rounded-2xl border border-line bg-ink/60 p-3">
      <div className="relative overflow-hidden rounded-xl border border-line bg-black">
        <video ref={videoRef} playsInline muted className="aspect-[4/3] w-full object-cover" />
        <canvas ref={canvasRef} className="hidden" />
        {state === "scanning" && (
          <div className="pointer-events-none absolute inset-0">
            <div className="fv-scanline" />
          </div>
        )}
        {state !== "scanning" && (
          <div className="absolute inset-0 grid place-items-center">
            <p className="px-4 text-center text-[10.5px] text-white/50">
              Point the camera at the ticket QR code
            </p>
          </div>
        )}
      </div>

      <div className="mt-2 flex gap-2">
        <button
          onClick={state === "scanning" ? stop : start}
          className="fv-tap flex flex-1 items-center justify-center gap-1.5 rounded-full bg-lime py-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink"
        >
          {state === "scanning" ? <CameraOff className="h-3 w-3" /> : <Camera className="h-3 w-3" />}
          {state === "scanning" ? "Stop camera" : "Start camera"}
        </button>
        <label className="fv-tap flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-line px-3 py-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-white/60">
          <ImageUp className="h-3 w-3" /> Image
          <input type="file" accept="image/*" className="hidden" onChange={(event) => decodeFile(event.target.files?.[0])} />
        </label>
      </div>

      {error && <p className="mt-1.5 text-[10px] text-warn">{error}</p>}
    </div>
  );
}