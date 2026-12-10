import { canonicalSlot } from "../lib/formations";

export const LINE_PALETTE = {
  FWD: {
    bg: "bg-[#FEF2F2]",
    ring: "border-[#F87171]",
    text: "text-[#991B1B]",
    tagBg: "bg-[#FEE2E2]",
    tagText: "text-[#9F1239]",
  },
  MID: {
    bg: "bg-[#ECFDF5]",
    ring: "border-[#10B981]",
    text: "text-[#065F46]",
    tagBg: "bg-[#E6F0EC]",
    tagText: "text-[#047857]",
  },
  DEF: {
    bg: "bg-[#EFF6FF]",
    ring: "border-[#60A5FA]",
    text: "text-[#1E3A8A]",
    tagBg: "bg-[#E0F2FE]",
    tagText: "text-[#0369A1]",
  },
  GK: {
    bg: "bg-[#FFFBEB]",
    ring: "border-[#F59E0B]",
    text: "text-[#92400E]",
    tagBg: "bg-[#FEF3C7]",
    tagText: "text-[#92400E]",
  },
};

const KNOWN_JERSEY_NUMBERS = {
  mbappe: "9",
  haaland: "9",
  vinicius: "7",
  salah: "11",
  bellingham: "5",
  "de bruyne": "17",
  rodri: "16",
  hernandez: "19",
  araujo: "4",
  "van dijk": "4",
  "alexander-arnold": "66",
  courtois: "1",
  neuer: "1",
  yamal: "19",
  rudiger: "22",
  valverde: "8",
  kimmich: "6",
  saliba: "2",
  pavard: "28",
  leao: "10",
  modric: "10",
  chiesa: "14",
  tchouameni: "14",
  rice: "41",
  casemiro: "18",
  "de ligt": "4",
  muller: "25",
  musiala: "42",
  kane: "9",
  pedri: "8",
  messi: "10",
  ronaldo: "7",
};

const DEFAULT_SLOT_NUMBERS = {
  GK: "1",
  RB: "2",
  LB: "3",
  CB: "4",
  LCB: "4",
  RCB: "5",
  DMF: "6",
  LDMF: "6",
  RDMF: "8",
  CMF: "8",
  LCMF: "8",
  RCMF: "14",
  AMF: "10",
  LAMF: "10",
  RAMF: "20",
  LWF: "7",
  LMF: "7",
  CF: "9",
  LCF: "9",
  RCF: "19",
  SS: "10",
  RWF: "11",
  RMF: "11",
};

export function getLineCategory(position) {
  const slot = canonicalSlot(position);
  if (slot === "GK") return "GK";
  if (["CB", "LCB", "CCB", "RCB", "LB", "RB", "LWB", "RWB"].includes(slot)) return "DEF";
  if (["DMF", "LDMF", "RDMF", "CMF", "LCMF", "RCMF", "AMF", "LAMF", "RAMF", "LMF", "RMF"].includes(slot)) {
    return "MID";
  }
  return "FWD";
}

export function getJerseyIdentity(name, position) {
  const raw = String(name || "").trim();
  const normalized = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  let number = null;
  for (const [key, num] of Object.entries(KNOWN_JERSEY_NUMBERS)) {
    if (normalized.includes(key)) {
      number = num;
      break;
    }
  }
  if (!number) {
    const slot = canonicalSlot(position);
    number = DEFAULT_SLOT_NUMBERS[slot] || "10";
  }

  const parts = raw
    .replace(/\./g, "")
    .split(/\s+/)
    .filter(Boolean);
  let initials = "PL";
  if (parts.length >= 2) {
    initials = `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  } else if (parts.length === 1) {
    initials = parts[0].slice(0, 2).toUpperCase();
  }

  return { number, initials, line: getLineCategory(position) };
}

export default function JerseyBadge({
  name,
  position,
  number: explicitNumber,
  initials: explicitInitials,
  size = "md",
  showInitials = true,
  className = "",
}) {
  const derived = getJerseyIdentity(name, position);
  const number = explicitNumber || derived.number;
  const initials = explicitInitials || derived.initials;
  const pal = LINE_PALETTE[derived.line] || LINE_PALETTE.MID;

  const sizeMap = {
    sm: "h-9 w-9 border-[1.75px] text-[13px]",
    md: "h-11 w-11 border-2 text-[14px]",
    lg: "h-[54px] w-[54px] border-2 text-[15px]",
  };

  return (
    <div
      aria-hidden="true"
      className={`inline-flex shrink-0 flex-col items-center justify-center rounded-full leading-none select-none ${
        pal.bg
      } ${pal.ring} ${pal.text} ${sizeMap[size] || sizeMap.md} ${className}`}
    >
      <span className="font-mono font-bold tabular-nums">{number}</span>
      {showInitials && size !== "sm" && (
        <span className="mt-0.5 text-[9px] font-semibold tracking-wider opacity-90">
          {initials}
        </span>
      )}
    </div>
  );
}
