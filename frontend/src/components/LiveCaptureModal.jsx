import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Camera, Check, Grid3x3, Monitor, RefreshCw, Smartphone, X } from "lucide-react";

export default function LiveCaptureModal({
  open,
  onClose,
  onCaptureFiles,
  targetLabel = "Upload Queue",
  singleShot = false,
}) {
  const fallbackInputId = useId();
  const fallbackInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState("environment");
  const [showGrid, setShowGrid] = useState(true);
  const [capturedFiles, setCapturedFiles] = useState([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [capturingScreen, setCapturingScreen] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      setCapturedFiles([]);
      setErrorMessage("");
      setStatusMessage("");
      return;
    }
    function onKeyDown(e) {
      if (e.key === "Escape") {
        stopStream();
        onClose?.();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, stopStream]);

  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  async function startRearCamera(nextFacing = facingMode) {
    setErrorMessage("");
    setStatusMessage("");
    stopStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMessage(
        "Direct browser viewfinder requires localhost or HTTPS. Use 'Native Device Camera' below to snap directly over local Wi-Fi."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: nextFacing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setErrorMessage(
        err?.name === "NotAllowedError"
          ? "Camera permission was denied. You can still use 'Native Device Camera' below."
          : "Could not access viewfinder stream. Use 'Native Device Camera' below instead."
      );
    }
  }

  function handleShutter() {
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
        const file = new File([blob], `camera-capture-${stamp}.jpg`, { type: "image/jpeg" });
        if (singleShot) {
          onCaptureFiles?.([file]);
          stopStream();
          onClose?.();
        } else {
          setCapturedFiles((prev) => [...prev, file]);
          setStatusMessage("Frame captured. Snap another or tap Done.");
        }
      },
      "image/jpeg",
      0.95
    );
  }

  async function handleInstantScreenCapture() {
    setErrorMessage("");
    setStatusMessage("");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setErrorMessage(
        "Desktop screen capture is only supported on desktop browsers over localhost or HTTPS."
      );
      return;
    }

    setCapturingScreen(true);
    let displayStream = null;
    try {
      displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "window" },
        audio: false,
      });

      const tempVideo = document.createElement("video");
      tempVideo.muted = true;
      tempVideo.playsInline = true;
      tempVideo.srcObject = displayStream;
      await tempVideo.play();

      // Wait briefly for the first crisp rendered video frame.
      await new Promise((resolve) => setTimeout(resolve, 180));

      const canvas = document.createElement("canvas");
      canvas.width = tempVideo.videoWidth || 1920;
      canvas.height = tempVideo.videoHeight || 1080;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable.");
      ctx.drawImage(tempVideo, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      for (const track of displayStream.getTracks()) {
        track.stop();
      }
      displayStream = null;

      if (!blob) throw new Error("Could not encode screen frame.");
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const file = new File([blob], `pc-screen-${stamp}.png`, { type: "image/png" });
      onCaptureFiles?.([file]);
      stopStream();
      onClose?.();
    } catch (err) {
      if (displayStream) {
        for (const track of displayStream.getTracks()) {
          track.stop();
        }
      }
      if (err?.name !== "NotAllowedError") {
        setErrorMessage(err?.message || "Could not capture PC screen.");
      }
    } finally {
      setCapturingScreen(false);
    }
  }

  function handleFallbackCameraFiles(e) {
    const incoming = Array.from(e.target.files || []).filter((f) => f.type.startsWith("image/"));
    e.target.value = "";
    if (incoming.length === 0) return;
    onCaptureFiles?.(singleShot ? [incoming[0]] : incoming);
    stopStream();
    onClose?.();
  }

  function commitCapturedQueue() {
    if (capturedFiles.length > 0) {
      onCaptureFiles?.(capturedFiles);
    }
    stopStream();
    onClose?.();
  }

  if (!open) return null;

  // Full-screen Camera Viewfinder Mode
  if (cameraActive) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Full-screen camera viewfinder"
        className="fixed inset-0 z-50 flex flex-col bg-black text-white"
      >
        {/* Top Viewfinder Controls */}
        <div className="flex items-center justify-between gap-3 bg-black/80 px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Align TV / Monitor Inside Frame</p>
            <p className="text-xs text-zinc-400">
              Target: {targetLabel} {capturedFiles.length > 0 ? `(${capturedFiles.length} snapped)` : ""}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={showGrid}
              onClick={() => setShowGrid((prev) => !prev)}
              aria-label="Toggle alignment grid guide"
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium ${
                showGrid
                  ? "border-emerald-400 bg-emerald-950/60 text-emerald-300"
                  : "border-zinc-700 bg-zinc-900 text-zinc-300"
              }`}
            >
              <Grid3x3 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Grid</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = facingMode === "environment" ? "user" : "environment";
                setFacingMode(next);
                startRearCamera(next);
              }}
              aria-label="Switch camera lens"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Flip</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopStream();
                if (capturedFiles.length === 0) onClose?.();
              }}
              aria-label="Close viewfinder"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Video Stream + Screen Alignment Grid Overlay */}
        <div className="relative flex-1 overflow-hidden bg-black">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="h-full w-full object-contain"
          />

          {showGrid && (
            <svg
              viewBox="0 0 1000 625"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {/* Outer 16:10 monitor alignment frame & corner brackets */}
              <rect
                x="70"
                y="55"
                width="860"
                height="515"
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1.5"
                strokeDasharray="8 6"
              />
              {/* Rule-of-thirds lines to keep TV/tablet horizon level */}
              <line x1="356" y1="55" x2="356" y2="570" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
              <line x1="643" y1="55" x2="643" y2="570" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
              <line x1="70" y1="226" x2="930" y2="226" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
              <line x1="70" y1="398" x2="930" y2="398" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
              {/* High-visibility corner L-brackets */}
              <g stroke="#10B981" strokeWidth="4" fill="none" strokeLinecap="round">
                <path d="M 70 95 L 70 55 L 110 55" />
                <path d="M 890 55 L 930 55 L 930 95" />
                <path d="M 70 530 L 70 570 L 110 570" />
                <path d="M 890 570 L 930 570 L 930 530" />
              </g>
            </svg>
          )}
        </div>

        {/* Bottom Shutter Bar */}
        <div className="safe-bottom flex items-center justify-between gap-4 bg-black/90 px-6 py-4">
          <div className="min-w-[96px] text-xs text-zinc-300">
            {statusMessage || "Keep text sharp & glare-free"}
          </div>

          <button
            type="button"
            onClick={handleShutter}
            aria-label="Capture photo"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-4 border-white bg-emerald-500 text-black shadow-lg transition-transform active:scale-95"
          >
            <Camera className="h-7 w-7" aria-hidden="true" />
          </button>

          <div className="flex min-w-[96px] justify-end">
            {capturedFiles.length > 0 && (
              <button
                type="button"
                onClick={commitCapturedQueue}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-black"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Use ({capturedFiles.length})</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Chooser Modal (Rear Viewfinder / Native Hardware Camera / PC Instant Screen Capture)
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-capture-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="panel w-full max-w-lg p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="live-capture-title" className="text-base font-semibold text-ink">
              Live Capture: {targetLabel}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Snap your eFootball TV/tablet screen with a guided camera viewfinder or grab an
              instant window frame on PC.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Live Capture dialog"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-ink-muted hover:bg-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <input
          ref={fallbackInputRef}
          id={fallbackInputId}
          type="file"
          accept="image/*"
          capture="environment"
          multiple={!singleShot}
          onChange={handleFallbackCameraFiles}
          className="sr-only"
        />

        <div className="mt-5 grid grid-cols-1 gap-3">
          {/* Option 1: Full-screen Guided Viewfinder */}
          <button
            type="button"
            onClick={() => startRearCamera("environment")}
            className="flex min-h-[64px] w-full items-center gap-3.5 rounded-xl border border-line bg-muted/60 p-4 text-left transition-colors hover:border-accent hover:bg-accent-soft"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-contrast">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Live Camera Viewfinder (Grid Guide)</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Full-screen rear camera with alignment grid for shooting a TV or monitor straight.
              </p>
            </div>
          </button>

          {/* Option 2: Native Hardware Camera Fallback (works over HTTP LAN Wi-Fi!) */}
          <button
            type="button"
            onClick={() => fallbackInputRef.current?.click()}
            className="flex min-h-[64px] w-full items-center gap-3.5 rounded-xl border border-line bg-muted/60 p-4 text-left transition-colors hover:border-accent hover:bg-accent-soft"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink">
              <Smartphone className="h-5 w-5 text-accent" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">
                Native Device Camera (Tablet / Phone Wi-Fi)
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Opens Xiaomi Pad 7 or phone camera app directly; works over local HTTP Wi-Fi IPs.
              </p>
            </div>
          </button>

          {/* Option 3: Instant 1-Frame PC Screen Capture */}
          <button
            type="button"
            disabled={capturingScreen}
            onClick={handleInstantScreenCapture}
            className="flex min-h-[64px] w-full items-center gap-3.5 rounded-xl border border-line bg-muted/60 p-4 text-left transition-colors hover:border-accent hover:bg-accent-soft disabled:opacity-50"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink">
              <Monitor className="h-5 w-5 text-accent" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">
                {capturingScreen ? "Capturing PC Frame..." : "Instant PC Screen Capture (1 Frame)"}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Select your eFootball PC window or monitor to grab a sharp lossless frame immediately.
              </p>
            </div>
          </button>
        </div>

        {errorMessage && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
