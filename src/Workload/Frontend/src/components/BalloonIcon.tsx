import { FLIGHT_PHASE_COLORS, type FlightPhase } from "@/lib/types";

/** Airborne balloon — colorful multi-stripe hot air balloon with basket */
export function AirborneBalloonIcon({ headingDeg = 0 }: { headingDeg?: number }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width="32"
      height="32"
      style={{ transform: `rotate(${headingDeg}deg)`, transformOrigin: "center" }}
    >
      {/* Shadow */}
      <ellipse cx="16" cy="30" rx="6" ry="2" fill="#000000" opacity="0.2" />
      
      {/* Envelope - multi-color stripes */}
      <ellipse cx="16" cy="12" rx="10" ry="12" fill="#EF4444" />
      <path d="M 11 4 Q 16 0 21 4 L 21 20 Q 16 24 11 20 Z" fill="#F59E0B" />
      <path d="M 6 12 Q 6 6 16 2 Q 26 6 26 12 Q 26 18 16 22 Q 6 18 6 12 Z" fill="#10B981" fillOpacity="0.6" />
      
      {/* Basket cables */}
      <line x1="10" y1="22" x2="13" y2="26" stroke="#8B4513" strokeWidth="0.5" />
      <line x1="16" y1="23" x2="16" y2="26" stroke="#8B4513" strokeWidth="0.5" />
      <line x1="22" y1="22" x2="19" y2="26" stroke="#8B4513" strokeWidth="0.5" />
      
      {/* Basket */}
      <rect x="13" y="26" width="6" height="3" rx="0.5" fill="#D2691E" stroke="#8B4513" strokeWidth="0.5" />
    </svg>
  );
}

/** Grounded balloon — gray/muted tones, smaller scale */
export function GroundedBalloonIcon() {
  return (
    <svg viewBox="0 0 32 32" width="28" height="28">
      {/* Envelope - muted gray */}
      <ellipse cx="16" cy="13" rx="8" ry="10" fill="#9CA3AF" />
      <path d="M 12 6 Q 16 3 20 6 L 20 20 Q 16 23 12 20 Z" fill="#6B7280" fillOpacity="0.5" />
      
      {/* Basket cables */}
      <line x1="11" y1="22" x2="14" y2="25" stroke="#4B5563" strokeWidth="0.5" />
      <line x1="16" y1="23" x2="16" y2="25" stroke="#4B5563" strokeWidth="0.5" />
      <line x1="21" y1="22" x2="18" y2="25" stroke="#4B5563" strokeWidth="0.5" />
      
      {/* Basket */}
      <rect x="14" y="25" width="4" height="2.5" rx="0.5" fill="#6B7280" stroke="#4B5563" strokeWidth="0.5" />
    </svg>
  );
}

/** Alert balloon — red-tinted with pulse animation and warning badge */
export function AlertBalloonIcon({ headingDeg = 0 }: { headingDeg?: number }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width="32"
      height="32"
      style={{ transform: `rotate(${headingDeg}deg)`, transformOrigin: "center" }}
    >
      <defs>
        <filter id="glow">
          <feGaussianBlur stdDeviation="2" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.7; transform: scale(1.05); }
        }
        .pulse-balloon { animation: pulse 2s ease-in-out infinite; transform-origin: center; }
      `}</style>
      
      {/* Shadow */}
      <ellipse cx="16" cy="30" rx="6" ry="2" fill="#000000" opacity="0.3" />
      
      {/* Envelope - red tinted */}
      <g className="pulse-balloon" filter="url(#glow)">
        <ellipse cx="16" cy="12" rx="10" ry="12" fill="#DC2626" />
        <path d="M 11 4 Q 16 0 21 4 L 21 20 Q 16 24 11 20 Z" fill="#B91C1C" />
      </g>
      
      {/* Basket cables */}
      <line x1="10" y1="22" x2="13" y2="26" stroke="#7C2D12" strokeWidth="0.5" />
      <line x1="16" y1="23" x2="16" y2="26" stroke="#7C2D12" strokeWidth="0.5" />
      <line x1="22" y1="22" x2="19" y2="26" stroke="#7C2D12" strokeWidth="0.5" />
      
      {/* Basket */}
      <rect x="13" y="26" width="6" height="3" rx="0.5" fill="#A16207" stroke="#7C2D12" strokeWidth="0.5" />
      
      {/* Warning badge */}
      <circle cx="24" cy="6" r="4" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1" />
      <text x="24" y="8.5" textAnchor="middle" fontSize="6" fill="#D97706">⚠</text>
    </svg>
  );
}

/** Descending balloon — orange-tinted with downward arrow */
export function DescendingBalloonIcon({ headingDeg = 0 }: { headingDeg?: number }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width="32"
      height="32"
      style={{ transform: `rotate(${headingDeg}deg)`, transformOrigin: "center" }}
    >
      {/* Shadow */}
      <ellipse cx="16" cy="30" rx="6" ry="2" fill="#000000" opacity="0.2" />
      
      {/* Envelope - orange tinted */}
      <ellipse cx="16" cy="12" rx="10" ry="12" fill="#F59E0B" />
      <path d="M 11 4 Q 16 0 21 4 L 21 20 Q 16 24 11 20 Z" fill="#D97706" />
      
      {/* Basket cables */}
      <line x1="10" y1="22" x2="13" y2="26" stroke="#92400E" strokeWidth="0.5" />
      <line x1="16" y1="23" x2="16" y2="26" stroke="#92400E" strokeWidth="0.5" />
      <line x1="22" y1="22" x2="19" y2="26" stroke="#92400E" strokeWidth="0.5" />
      
      {/* Basket */}
      <rect x="13" y="26" width="6" height="3" rx="0.5" fill="#B45309" stroke="#92400E" strokeWidth="0.5" />
      
      {/* Downward arrow overlay */}
      <circle cx="24" cy="8" r="4" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="0.8" />
      <path d="M 24 5 L 24 10 M 22 8 L 24 10 L 26 8" stroke="#D97706" strokeWidth="1.5" fill="none" />
    </svg>
  );
}

function getGroundedBalloonHtml(envelopeFill: string, accentFill: string): string {
  return `
    <div>
      <svg viewBox="0 0 32 32" width="28" height="28">
        <ellipse cx="16" cy="13" rx="8" ry="10" fill="${envelopeFill}"/>
        <path d="M 12 6 Q 16 3 20 6 L 20 20 Q 16 23 12 20 Z" fill="${accentFill}" fill-opacity="0.55"/>
        <line x1="11" y1="22" x2="14" y2="25" stroke="#4B5563" stroke-width="0.5"/>
        <line x1="16" y1="23" x2="16" y2="25" stroke="#4B5563" stroke-width="0.5"/>
        <line x1="21" y1="22" x2="18" y2="25" stroke="#4B5563" stroke-width="0.5"/>
        <rect x="14" y="25" width="4" height="2.5" rx="0.5" fill="${accentFill}" stroke="#4B5563" stroke-width="0.5"/>
      </svg>
    </div>`;
}

function getAirborneBalloonHtml(
  headingDeg: number,
  envelopeFill: string,
  accentFill: string,
  overlayFill: string,
): string {
  return `
    <div style="transform: rotate(${headingDeg}deg)">
      <svg viewBox="0 0 32 32" width="32" height="32">
        <ellipse cx="16" cy="30" rx="6" ry="2" fill="#000000" opacity="0.2"/>
        <ellipse cx="16" cy="12" rx="10" ry="12" fill="${envelopeFill}"/>
        <path d="M 11 4 Q 16 0 21 4 L 21 20 Q 16 24 11 20 Z" fill="${accentFill}"/>
        <path d="M 6 12 Q 6 6 16 2 Q 26 6 26 12 Q 26 18 16 22 Q 6 18 6 12 Z" fill="${overlayFill}" fill-opacity="0.45"/>
        <line x1="10" y1="22" x2="13" y2="26" stroke="#8B4513" stroke-width="0.5"/>
        <line x1="16" y1="23" x2="16" y2="26" stroke="#8B4513" stroke-width="0.5"/>
        <line x1="22" y1="22" x2="19" y2="26" stroke="#8B4513" stroke-width="0.5"/>
        <rect x="13" y="26" width="6" height="3" rx="0.5" fill="#D2691E" stroke="#8B4513" stroke-width="0.5"/>
      </svg>
    </div>`;
}

/** Get balloon icon HTML for Leaflet divIcon */
export function getBalloonIcon(
  flightPhase: FlightPhase,
  isAlert: boolean,
  headingDeg = 0
): string {
  if (isAlert) {
    return `
      <div style="transform: rotate(${headingDeg}deg)">
        <svg viewBox="0 0 32 32" width="32" height="32">
          <defs>
            <filter id="glow-${flightPhase}">
              <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
              <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>
          <ellipse cx="16" cy="30" rx="6" ry="2" fill="#000000" opacity="0.3"/>
          <g filter="url(#glow-${flightPhase})">
            <ellipse cx="16" cy="12" rx="10" ry="12" fill="#DC2626"/>
            <path d="M 11 4 Q 16 0 21 4 L 21 20 Q 16 24 11 20 Z" fill="#B91C1C"/>
          </g>
          <line x1="10" y1="22" x2="13" y2="26" stroke="#7C2D12" stroke-width="0.5"/>
          <line x1="16" y1="23" x2="16" y2="26" stroke="#7C2D12" stroke-width="0.5"/>
          <line x1="22" y1="22" x2="19" y2="26" stroke="#7C2D12" stroke-width="0.5"/>
          <rect x="13" y="26" width="6" height="3" rx="0.5" fill="#A16207" stroke="#7C2D12" stroke-width="0.5"/>
          <circle cx="24" cy="6" r="4" fill="#FEF3C7" stroke="#F59E0B" stroke-width="1"/>
          <text x="24" y="8.5" text-anchor="middle" font-size="6" fill="#D97706">⚠</text>
        </svg>
      </div>`;
  }

  if (flightPhase === "descending") {
    return `
      <div style="transform: rotate(${headingDeg}deg)">
        <svg viewBox="0 0 32 32" width="32" height="32">
          <ellipse cx="16" cy="30" rx="6" ry="2" fill="#000000" opacity="0.2"/>
          <ellipse cx="16" cy="12" rx="10" ry="12" fill="${FLIGHT_PHASE_COLORS.descending}"/>
          <path d="M 11 4 Q 16 0 21 4 L 21 20 Q 16 24 11 20 Z" fill="#D97706"/>
          <line x1="10" y1="22" x2="13" y2="26" stroke="#92400E" stroke-width="0.5"/>
          <line x1="16" y1="23" x2="16" y2="26" stroke="#92400E" stroke-width="0.5"/>
          <line x1="22" y1="22" x2="19" y2="26" stroke="#92400E" stroke-width="0.5"/>
          <rect x="13" y="26" width="6" height="3" rx="0.5" fill="#B45309" stroke="#92400E" stroke-width="0.5"/>
          <circle cx="24" cy="8" r="4" fill="#FEF3C7" stroke="#F59E0B" stroke-width="0.8"/>
          <path d="M 24 5 L 24 10 M 22 8 L 24 10 L 26 8" stroke="#D97706" stroke-width="1.5" fill="none"/>
        </svg>
      </div>`;
  }

  if (flightPhase === "preflight") {
    return getGroundedBalloonHtml(FLIGHT_PHASE_COLORS.preflight, "#4B5563");
  }

  if (flightPhase === "landed") {
    return getGroundedBalloonHtml(FLIGHT_PHASE_COLORS.landed, "#6B7280");
  }

  if (flightPhase === "ascending") {
    return getAirborneBalloonHtml(
      headingDeg,
      FLIGHT_PHASE_COLORS.ascending,
      "#059669",
      "#D1FAE5",
    );
  }

  return getAirborneBalloonHtml(
    headingDeg,
    FLIGHT_PHASE_COLORS.cruising,
    "#1D4ED8",
    "#BFDBFE",
  );
}
