import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { WifiOff, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useCeremony } from "@/lib/socket";
import { cn } from "@/lib/utils";
import { ThemeSchema, type Phase } from "@shared/protocol";
import { Curtain2D } from "./Curtain2D";
import { StatementsOverlay } from "./StatementsOverlay";
import { TitleReveal } from "./TitleReveal";

const CurtainScene3D = lazy(() =>
  import("./CurtainScene3D").then((m) => ({ default: m.CurtainScene3D })),
);

const DEFAULT_TITLE = "Srujan 2026";
const DEFAULT_TAGLINE =
  "Annual Technical Innovation & Problem-Solving Conclave";

function webglSupported(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}

interface CurtainErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface CurtainErrorBoundaryState {
  hasError: boolean;
}

class CurtainErrorBoundary extends Component<
  CurtainErrorBoundaryProps,
  CurtainErrorBoundaryState
> {
  state: CurtainErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): CurtainErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function Stage() {
  const {
    state,
    connected,
    hasConnectedOnce,
    serverNow,
    progress,
    visibility,
    applyLocalOverride,
    isLocalOverride,
  } = useCeremony({ role: "stage" });

  const [cursorHidden, setCursorHidden] = useState(false);
  const [dismissedAtSeq, setDismissedAtSeq] = useState<number | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const [is2DQueryMode] = useState(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("mode") === "2d"
      : false,
  );
  const [hasWebGL] = useState(() => webglSupported());
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );

  // Listen to prefers-reduced-motion changes reactively
  useEffect(() => {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  const phase: Phase = state?.phase ?? "closed";
  const currentSeq = state?.seq ?? -1;
  const isClosedState =
    phase === "closed" && !isLocalOverride && progress < 0.001;
  const showFullscreenHint = isClosedState && dismissedAtSeq !== currentSeq;
  const use2DMode =
    is2DQueryMode || prefersReducedMotion || !hasWebGL || webglFailed;

  // Apply theme from URL override (?theme=...) or server state onto <html>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const parsed = ThemeSchema.safeParse(params.get("theme"));
    if (parsed.success) {
      document.documentElement.dataset.theme = parsed.data;
      return;
    }
    if (state?.theme) {
      document.documentElement.dataset.theme = state.theme;
    }
  }, [state?.theme]);

  // Auto-hide fullscreen hint after 5s when closed
  useEffect(() => {
    if (!isClosedState) {
      return;
    }
    const timer = window.setTimeout(() => {
      setDismissedAtSeq(currentSeq);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [isClosedState, currentSeq]);

  // Auto-hide cursor after 2s of mouse/touch inactivity
  useEffect(() => {
    let inactivityTimer: number | undefined;

    const resetTimer = () => {
      setCursorHidden(false);
      if (inactivityTimer !== undefined) {
        window.clearTimeout(inactivityTimer);
      }
      inactivityTimer = window.setTimeout(() => {
        setCursorHidden(true);
      }, 2000);
    };

    resetTimer();
    window.addEventListener("mousemove", resetTimer, { passive: true });
    window.addEventListener("mousedown", resetTimer, { passive: true });
    window.addEventListener("touchstart", resetTimer, { passive: true });

    return () => {
      if (inactivityTimer !== undefined) {
        window.clearTimeout(inactivityTimer);
      }
      window.removeEventListener("mousemove", resetTimer);
      window.removeEventListener("mousedown", resetTimer);
      window.removeEventListener("touchstart", resetTimer);
    };
  }, []);

  // Keyboard shortcuts: F for fullscreen, Space/Enter for break-glass local override when closed
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === "f" || event.key === "F") {
        event.preventDefault();
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        } else {
          void document.documentElement.requestFullscreen().catch(() => {});
        }
        return;
      }

      if (
        (event.key === " " || event.key === "Enter") &&
        (!state || state.phase === "closed") &&
        !isLocalOverride
      ) {
        event.preventDefault();
        applyLocalOverride();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [applyLocalOverride, isLocalOverride, state]);

  const showReconnecting = !connected && hasConnectedOnce;
  const fallbackCurtain = (
    <Curtain2D progress={progress} visibility={visibility} phase={phase} />
  );

  return (
    <div
      className={cn(
        "relative min-h-dvh w-full overflow-hidden lg:h-dvh",
        visibility > 0.001 && "h-dvh",
        cursorHidden && "cursor-none",
      )}
    >
      <TitleReveal
        title={state?.title ?? DEFAULT_TITLE}
        tagline={state?.tagline ?? DEFAULT_TAGLINE}
        phase={phase}
        progress={progress}
      />

      {state?.phase === "problems" ? (
        <StatementsOverlay state={state} serverNow={serverNow} />
      ) : null}

      {use2DMode ? (
        fallbackCurtain
      ) : (
        <CurtainErrorBoundary fallback={fallbackCurtain}>
          <Suspense fallback={fallbackCurtain}>
            <CurtainScene3D
              progress={progress}
              visibility={visibility}
              phase={phase}
              onWebGLError={() => setWebglFailed(true)}
            />
          </Suspense>
        </CurtainErrorBoundary>
      )}

      {showFullscreenHint && isClosedState ? (
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-6 left-1/2 z-40 -translate-x-1/2"
        >
          {/* <span className="inline-block rounded-full border border-curtain-border bg-curtain-surface/90 px-4 py-1.5 font-mono text-xs tracking-widest text-curtain-fg uppercase shadow-md">
            PRESS F FOR FULLSCREEN
          </span> */}
        </div>
      ) : null}

      {isLocalOverride || showReconnecting ? (
        <div className="pointer-events-none fixed top-4 right-4 z-50 flex flex-wrap items-center justify-end gap-2">
          {isLocalOverride ? (
            <Badge
              variant="outline"
              className="border-curtain-border bg-curtain-surface px-3 py-1 font-mono text-xs font-semibold tracking-wider text-curtain-fg uppercase shadow-md"
            >
              <Zap className="size-3.5" aria-hidden="true" />
              LOCAL OVERRIDE
            </Badge>
          ) : null}

          {showReconnecting ? (
            <Badge
              variant="destructive"
              className="border-destructive bg-destructive px-3 py-1 font-mono text-xs font-semibold tracking-wider text-destructive-foreground uppercase shadow-md"
            >
              <WifiOff className="size-3.5" aria-hidden="true" />
              RECONNECTING...
            </Badge>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
