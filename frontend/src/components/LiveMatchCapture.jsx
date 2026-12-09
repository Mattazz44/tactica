import { useEffect, useRef, useState } from "react";
import { Camera, Monitor, Square, Video } from "lucide-react";

export default function LiveMatchCapture({
  onCaptureStats,
  onCaptureGameplay,
  disabled = false,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [activeMode, setActiveMode] = useState(null); // "camera" | "screen" | null
  const [error, setError] = useState("");
  const [captureNotice, setCaptureNotice] = useState("");

  const stopStream = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActiveMode(null);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  async function startCapture(mode) {
    setError("");
    setCaptureNotice("");
    stopStream();

    if (!navigator.mediaDevices) {
      setError("Live camera/screen capture requires HTTPS or localhost in this browser.");
      return;
    }

    try {
      const stream =
        mode === "screen"
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
          : await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
              audio: false,
            });

      streamRef.current = stream;
      setActiveMode(mode);

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.addEventListener("ended", () => stopStream());
      }

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setError(
        err?.name === "NotAllowedError"
          ? "Permission denied for camera or screen sharing."
          : err?.message || "Could not start live video feed."
      );
    }
  }

  function snapFrame(target) {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const filename = `live-${target}-${stamp}.jpg`;
        const file = new File([blob], filename, { type: "image/jpeg" });
        if (target === "stats") {
          onCaptureStats?.(file);
          setCaptureNotice("Captured frame into Match Stats & Formation.");
        } else {
          onCaptureGameplay?.(file);
          setCaptureNotice("Captured frame into Gameplay & Radar.");
        }
      },
      "image/jpeg",
      0.9
    );
  }

  return (
    <div className="rounded-xl border border-line bg-muted/50 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-accent">
            <Video className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-medium text-ink">Live Match Feed</p>
            <p className="text-xs text-ink-muted">
              Watch your match via camera or screen share and snap frames directly into the analyzer.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!activeMode ? (
            <>
              <button
                type="button"
                disabled={disabled}
                onClick={() => startCapture("camera")}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink shadow-card transition-colors hover:bg-muted disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                <span>Start Camera</span>
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => startCapture("screen")}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink shadow-card transition-colors hover:bg-muted disabled:opacity-50"
              >
                <Monitor className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                <span>Share Screen</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={stopStream}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Stop Feed</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-300">
          {error}
        </p>
      )}

      {activeMode && (
        <div className="mt-4 space-y-3">
          <div className="overflow-hidden rounded-xl border border-line bg-black">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="aspect-video max-h-72 w-full object-contain"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={() => snapFrame("stats")}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                Snap as Match Stats
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => snapFrame("gameplay")}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink shadow-card transition-colors hover:bg-muted disabled:opacity-50"
              >
                Snap as Gameplay Frame
              </button>
            </div>

            {captureNotice && (
              <span className="text-xs font-medium text-accent">{captureNotice}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
