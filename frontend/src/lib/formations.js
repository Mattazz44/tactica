export const POSITION_FILTERS = [
  "ALL",
  "CF",
  "LWF",
  "RWF",
  "AMF",
  "CMF",
  "DMF",
  "LB",
  "RB",
  "CB",
  "GK",
];

export const COMMON_PLAYSTYLES = [
  "Goal Poacher",
  "Fox in the Box",
  "Deep-Lying Forward",
  "Target Man",
  "Prolific Winger",
  "Roaming Flank",
  "Creative Playmaker",
  "Hole Player",
  "Box-to-Box",
  "Orchestrator",
  "Anchor Man",
  "Destroyer",
  "Build Up",
  "Extra Frontman",
  "Defensive Full-back",
  "Offensive Full-back",
  "Full-back Finisher",
  "Offensive Goalkeeper",
  "Defensive Goalkeeper",
];

export const COMMON_SKILLS = [
  "Super-sub",
  "Double Touch",
  "Through Passing",
  "One-touch Pass",
  "First-time Shot",
  "Long-Range Curled",
  "Pinpoint Crossing",
  "Interception",
  "Blocker",
  "Man Marking",
  "Aerial Superiority",
  "Fighting Spirit",
];

// Vertical pitch coordinates: x (left 0 -> right 100), y (attack top 0 -> GK bottom 100).
const SLOT_COORDS = {
  GK: { x: 50, y: 91 },
  LB: { x: 14, y: 66 },
  LWB: { x: 13, y: 58 },
  LCB: { x: 34, y: 73 },
  CCB: { x: 50, y: 74 },
  CB: { x: 50, y: 73 },
  RCB: { x: 66, y: 73 },
  RB: { x: 86, y: 66 },
  RWB: { x: 87, y: 58 },
  LDMF: { x: 35, y: 52 },
  DMF: { x: 50, y: 53 },
  RDMF: { x: 65, y: 52 },
  LMF: { x: 15, y: 44 },
  LCMF: { x: 32, y: 45 },
  CMF: { x: 50, y: 45 },
  RCMF: { x: 68, y: 45 },
  RMF: { x: 85, y: 44 },
  LAMF: { x: 30, y: 34 },
  AMF: { x: 50, y: 34 },
  RAMF: { x: 70, y: 34 },
  LWF: { x: 18, y: 21 },
  RWF: { x: 82, y: 21 },
  LSS: { x: 34, y: 23 },
  SS: { x: 50, y: 23 },
  RSS: { x: 66, y: 23 },
  LCF: { x: 36, y: 12 },
  CF: { x: 50, y: 12 },
  RCF: { x: 64, y: 12 },
};

const DUPLICATE_SPREADS = {
  CB: [
    { x: 34, y: 73 },
    { x: 66, y: 73 },
    { x: 50, y: 75 },
  ],
  DMF: [
    { x: 35, y: 52 },
    { x: 65, y: 52 },
  ],
  CMF: [
    { x: 32, y: 45 },
    { x: 68, y: 45 },
    { x: 50, y: 47 },
  ],
  AMF: [
    { x: 32, y: 34 },
    { x: 68, y: 34 },
    { x: 50, y: 35 },
  ],
  CF: [
    { x: 36, y: 12 },
    { x: 64, y: 12 },
    { x: 50, y: 11 },
  ],
  SS: [
    { x: 34, y: 23 },
    { x: 66, y: 23 },
  ],
};

export function canonicalSlot(rawSlot) {
  const cleaned = String(rawSlot || "CMF")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/[0-9]+$/g, "");

  if (SLOT_COORDS[cleaned]) return cleaned;
  if (cleaned.includes("GK")) return "GK";
  if (cleaned.includes("LCB")) return "LCB";
  if (cleaned.includes("RCB")) return "RCB";
  if (cleaned.includes("CB")) return "CB";
  if (cleaned.includes("LB")) return "LB";
  if (cleaned.includes("RB")) return "RB";
  if (cleaned.includes("LDM")) return "LDMF";
  if (cleaned.includes("RDM")) return "RDMF";
  if (cleaned.includes("DM")) return "DMF";
  if (cleaned.includes("LCM")) return "LCMF";
  if (cleaned.includes("RCM")) return "RCMF";
  if (cleaned.includes("LM")) return "LMF";
  if (cleaned.includes("RM")) return "RMF";
  if (cleaned.includes("CM")) return "CMF";
  if (cleaned.includes("LAM")) return "LAMF";
  if (cleaned.includes("RAM")) return "RAMF";
  if (cleaned.includes("AM")) return "AMF";
  if (cleaned.includes("LW")) return "LWF";
  if (cleaned.includes("RW")) return "RWF";
  if (cleaned.includes("LCF")) return "LCF";
  if (cleaned.includes("RCF")) return "RCF";
  if (cleaned.includes("SS")) return "SS";
  if (cleaned.includes("CF") || cleaned.includes("ST")) return "CF";
  return "CMF";
}

function separateOverlaps(nodes) {
  const result = nodes.map((n) => ({ ...n }));
  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 0; i < result.length; i += 1) {
      for (let j = i + 1; j < result.length; j += 1) {
        const dx = result[j].vx - result[i].vx;
        const dy = result[j].vy - result[i].vy;
        const dist = Math.hypot(dx, dy);
        if (dist < 13) {
          const pushX = dist < 0.1 ? 8 : (dx / dist) * 6;
          result[i].vx = Math.max(12, Math.min(88, result[i].vx - pushX));
          result[j].vx = Math.max(12, Math.min(88, result[j].vx + pushX));
        }
      }
    }
  }
  return result;
}

export function layoutStartingXI(startingXI, orientation = "vertical") {
  const grouped = new Map();
  for (const player of startingXI) {
    const slot = canonicalSlot(player.position_slot);
    if (!grouped.has(slot)) grouped.set(slot, []);
    grouped.get(slot).push(player);
  }

  const cursors = new Map();
  const rawNodes = startingXI.map((player, index) => {
    const slot = canonicalSlot(player.position_slot);
    const groupCount = grouped.get(slot)?.length || 1;
    const seenIndex = cursors.get(slot) || 0;
    cursors.set(slot, seenIndex + 1);

    let coord = SLOT_COORDS[slot] || { x: 50, y: 50 };
    if (groupCount > 1) {
      const preset = DUPLICATE_SPREADS[slot];
      if (preset && preset[seenIndex]) {
        coord = preset[seenIndex];
      } else {
        const offset = (seenIndex - (groupCount - 1) / 2) * 20;
        coord = { x: Math.max(14, Math.min(86, coord.x + offset)), y: coord.y };
      }
    }

    if (slot === "CB" && groupCount === 3) {
      const threeBack = [
        { x: 24, y: 73 },
        { x: 50, y: 75 },
        { x: 76, y: 73 },
      ];
      coord = threeBack[seenIndex] || coord;
    }

    return {
      key: `${player.player_name}-${index}`,
      index,
      player,
      vx: coord.x,
      vy: coord.y,
    };
  });

  return separateOverlaps(rawNodes).map((node) => {
    if (orientation === "horizontal") {
      return {
        ...node,
        x: Math.round((100 - node.vy) * 10) / 10,
        y: Math.round(node.vx * 10) / 10,
      };
    }
    return {
      ...node,
      x: Math.round(node.vx * 10) / 10,
      y: Math.round(node.vy * 10) / 10,
    };
  });
}

export function getShortPlayerName(fullName) {
  const parts = String(fullName || "").trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || "";
  if (parts[0].endsWith(".") || parts[0].length <= 2) {
    return parts.slice(1).join(" ");
  }
  const last = parts[parts.length - 1];
  if (/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(last) && parts.length >= 2) {
    return `${parts[parts.length - 2]} ${last}`;
  }
  return last;
}

export function evaluateLineSynergy(startingXI = []) {
  const byLine = { def: [], mid: [], att: [] };

  for (const p of startingXI) {
    const slot = canonicalSlot(p.position_slot);
    const style = String(p.playstyle || "").toLowerCase();
    if (["LB", "LWB", "LCB", "CCB", "CB", "RCB", "RB", "RWB"].includes(slot)) {
      byLine.def.push({ slot, style });
    } else if (["LDMF", "DMF", "RDMF", "LMF", "LCMF", "CMF", "RCMF", "RMF"].includes(slot)) {
      byLine.mid.push({ slot, style });
    } else if (slot !== "GK") {
      byLine.att.push({ slot, style });
    }
  }

  // 1. Defensive Line Synergy
  const cbs = byLine.def.filter((d) => d.slot.includes("CB"));
  const hasBuildUpCb = cbs.some((d) => d.style.includes("build up"));
  const aggressiveCbCount = cbs.filter(
    (d) => d.style.includes("destroyer") || d.style.includes("extra frontman")
  ).length;
  const hasDefFullback = byLine.def.some((d) => d.style.includes("defensive full-back"));

  let defResult;
  if (hasBuildUpCb && aggressiveCbCount >= 1) {
    defResult = {
      line: "Defense",
      status: "optimal",
      label: "Optimal CB Pair",
      detail: "Build Up + Destroyer combines calm cover with aggressive ball-winning.",
    };
  } else if (aggressiveCbCount >= 2 && !hasBuildUpCb) {
    defResult = {
      line: "Defense",
      status: "caution",
      label: "High Step-Out Risk",
      detail: "Multiple aggressive CBs without a Build Up partner can expose through-ball channels.",
    };
  } else if (hasBuildUpCb || hasDefFullback) {
    defResult = {
      line: "Defense",
      status: "balanced",
      label: "Compact Shape",
      detail: "Disciplined defensive line spacing with reliable first-phase distribution.",
    };
  } else {
    defResult = {
      line: "Defense",
      status: "balanced",
      label: "Standard Line",
      detail: "Monitor full-back pushes so center-backs are not isolated wide.",
    };
  }

  // 2. Midfield Shield Synergy
  const hasAnchorMan = byLine.mid.some((m) => m.style.includes("anchor man"));
  const hasOrchestrator = byLine.mid.some((m) => m.style.includes("orchestrator"));
  const hasB2BOrDestroyer = byLine.mid.some(
    (m) => m.style.includes("box-to-box") || m.style.includes("destroyer")
  );

  let midResult;
  if (hasAnchorMan && (hasB2BOrDestroyer || hasOrchestrator)) {
    midResult = {
      line: "Midfield",
      status: "optimal",
      label: "Counter Protection",
      detail: "Anchor Man locks Zone 14 while midfield partners progress the ball.",
    };
  } else if (hasAnchorMan) {
    midResult = {
      line: "Midfield",
      status: "optimal",
      label: "Anchor Man Shield",
      detail: "Dedicated holding pivot protects against central counter-attacks.",
    };
  } else if (hasOrchestrator && hasB2BOrDestroyer) {
    midResult = {
      line: "Midfield",
      status: "balanced",
      label: "Balanced Pivot",
      detail: "Orchestrator tempo paired with Box-to-Box/Destroyer ball recovery.",
    };
  } else if (hasB2BOrDestroyer) {
    midResult = {
      line: "Midfield",
      status: "balanced",
      label: "Mobile Engine",
      detail: "High work-rate midfield; consider Anchoring/Defensive on one pivot.",
    };
  } else {
    midResult = {
      line: "Midfield",
      status: "caution",
      label: "Open Central Pivot",
      detail: "No Anchor Man or ball-winner in midfield; guard central turnovers carefully.",
    };
  }

  // 3. Attacking Line Synergy
  const allForwardPool = [...byLine.att, ...byLine.mid];
  const hasDepthRunner = byLine.att.some(
    (a) => a.style.includes("goal poacher") || a.style.includes("fox in the box")
  );
  const hasCreatorOrWingRunner = allForwardPool.some(
    (a) =>
      a.style.includes("hole player") ||
      a.style.includes("prolific winger") ||
      a.style.includes("roaming flank") ||
      a.style.includes("creative playmaker")
  );

  let attResult;
  if (hasDepthRunner && hasCreatorOrWingRunner) {
    attResult = {
      line: "Attack",
      status: "optimal",
      label: "Depth + Link Synergy",
      detail: "Box striker runs behind while wide/AMF playstyles attack half-spaces.",
    };
  } else if (hasDepthRunner || hasCreatorOrWingRunner) {
    attResult = {
      line: "Attack",
      status: "balanced",
      label: "Direct Penetration",
      detail: "Clear vertical threat on transitions into the final third.",
    };
  } else {
    attResult = {
      line: "Attack",
      status: "caution",
      label: "Ball-to-Feet Heavy",
      detail: "Limited automatic runs behind; trigger manual pass-and-run combinations.",
    };
  }

  return [defResult, midResult, attResult];
}
