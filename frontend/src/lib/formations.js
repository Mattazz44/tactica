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
  GK: { x: 50, y: 89 },
  LB: { x: 13, y: 69 },
  LWB: { x: 13, y: 56 },
  LCB: { x: 34, y: 73 },
  CCB: { x: 50, y: 72 },
  CB: { x: 50, y: 72 },
  RCB: { x: 66, y: 73 },
  RB: { x: 87, y: 69 },
  RWB: { x: 87, y: 56 },
  LDMF: { x: 34, y: 55 },
  DMF: { x: 50, y: 56 },
  RDMF: { x: 66, y: 55 },
  LMF: { x: 14, y: 44 },
  LCMF: { x: 33, y: 42 },
  CMF: { x: 50, y: 44 },
  RCMF: { x: 67, y: 42 },
  RMF: { x: 86, y: 44 },
  LAMF: { x: 33, y: 38 },
  AMF: { x: 50, y: 36 },
  RAMF: { x: 67, y: 38 },
  LWF: { x: 17, y: 20 },
  RWF: { x: 83, y: 20 },
  LSS: { x: 33, y: 23 },
  SS: { x: 50, y: 23 },
  RSS: { x: 67, y: 23 },
  LCF: { x: 35, y: 14 },
  CF: { x: 50, y: 12 },
  RCF: { x: 65, y: 14 },
};

const DUPLICATE_SPREADS = {
  CB: [
    { x: 34, y: 73 },
    { x: 66, y: 73 },
    { x: 50, y: 75 },
  ],
  DMF: [
    { x: 34, y: 55 },
    { x: 66, y: 55 },
  ],
  CMF: [
    { x: 33, y: 42 },
    { x: 67, y: 42 },
    { x: 50, y: 54 },
  ],
  AMF: [
    { x: 33, y: 38 },
    { x: 67, y: 38 },
    { x: 50, y: 34 },
  ],
  CF: [
    { x: 35, y: 14 },
    { x: 65, y: 14 },
    { x: 50, y: 11 },
  ],
  SS: [
    { x: 33, y: 23 },
    { x: 67, y: 23 },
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

const CENTRAL_MID_SLOTS = new Set([
  "DMF",
  "LDMF",
  "RDMF",
  "CMF",
  "LCMF",
  "RCMF",
  "AMF",
  "LAMF",
  "RAMF",
]);

function separateOverlaps(nodes) {
  const MIN_DIST = 16;
  const result = nodes.map((n) => ({ ...n }));
  for (let pass = 0; pass < 10; pass += 1) {
    let moved = false;
    for (let i = 0; i < result.length; i += 1) {
      for (let j = i + 1; j < result.length; j += 1) {
        const dx = result[j].vx - result[i].vx;
        const dy = result[j].vy - result[i].vy;
        const dist = Math.hypot(dx, dy);
        if (dist < MIN_DIST) {
          moved = true;
          const overlap = (MIN_DIST - dist) / 2 + 0.6;
          if (Math.abs(dx) < 2.5) {
            // Break vertical central stacks horizontally into a wide triangle
            const spreadX = Math.max(overlap, 9);
            result[i].vx = Math.max(12, Math.min(88, result[i].vx - spreadX));
            result[j].vx = Math.max(12, Math.min(88, result[j].vx + spreadX));
            const nudgeY = dy >= 0 ? 1.5 : -1.5;
            result[i].vy = Math.max(10, Math.min(89, result[i].vy - nudgeY));
            result[j].vy = Math.max(10, Math.min(89, result[j].vy + nudgeY));
          } else {
            const nx = dx / (dist || 1);
            const ny = dy / (dist || 1);
            result[i].vx = Math.max(12, Math.min(88, result[i].vx - nx * overlap));
            result[j].vx = Math.max(12, Math.min(88, result[j].vx + nx * overlap));
            result[i].vy = Math.max(10, Math.min(89, result[i].vy - ny * overlap));
            result[j].vy = Math.max(10, Math.min(89, result[j].vy + ny * overlap));
          }
        }
      }
    }
    if (!moved) break;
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
        const offset = (seenIndex - (groupCount - 1) / 2) * 24;
        coord = { x: Math.max(13, Math.min(87, coord.x + offset)), y: coord.y };
      }
    }

    if (slot === "CB" && groupCount === 3) {
      const threeBack = [
        { x: 22, y: 71 },
        { x: 50, y: 72 },
        { x: 78, y: 71 },
      ];
      coord = threeBack[seenIndex] || coord;
    }

    return {
      key: `${player.player_name}-${index}`,
      index,
      slot,
      player,
      vx: coord.x,
      vy: coord.y,
    };
  });

  // Formation-aware central midfield triangle/pivot spread (prevents vertical stacks like DMF + CMF + AMF)
  const centralMids = rawNodes.filter((n) => CENTRAL_MID_SLOTS.has(n.slot));
  if (centralMids.length === 3) {
    const dmfs = centralMids.filter((n) => n.slot.includes("DMF"));
    const upperMids = centralMids.filter((n) => !n.slot.includes("DMF"));

    if (dmfs.length === 1 && upperMids.length === 2) {
      // Wide 4-3-3 / 3-5-2 triangle: 1 DMF bottom-center (50, 56), 2 CMF/AMF upper-left (33, 42) & upper-right (67, 42)
      dmfs[0].vx = 50;
      dmfs[0].vy = 56;
      const leftFirst =
        upperMids[0].slot.startsWith("R") || upperMids[1].slot.startsWith("L")
          ? [upperMids[1], upperMids[0]]
          : [upperMids[0], upperMids[1]];
      leftFirst[0].vx = 33;
      leftFirst[0].vy = 42;
      leftFirst[1].vx = 67;
      leftFirst[1].vy = 42;
    } else if (dmfs.length === 2 && upperMids.length === 1) {
      // 4-2-1-3 / 4-2-3-1 double pivot: 2 DMF (34, 55) & (66, 55), 1 AMF/CMF top-center (50, 36)
      dmfs[0].vx = 34;
      dmfs[0].vy = 55;
      dmfs[1].vx = 66;
      dmfs[1].vy = 55;
      upperMids[0].vx = 50;
      upperMids[0].vy = 36;
    } else {
      // Generic 3-mid triangle (e.g., 2 CMF + 1 AMF or 3 CMF)
      const amf = centralMids.find((n) => n.slot.includes("AMF"));
      if (amf) {
        const others = centralMids.filter((n) => n !== amf);
        amf.vx = 50;
        amf.vy = 36;
        others[0].vx = 33;
        others[0].vy = 53;
        others[1].vx = 67;
        others[1].vy = 53;
      } else {
        centralMids[0].vx = 50;
        centralMids[0].vy = 56;
        centralMids[1].vx = 33;
        centralMids[1].vy = 42;
        centralMids[2].vx = 67;
        centralMids[2].vy = 42;
      }
    }
  } else if (centralMids.length === 2) {
    // 4-4-2 / 4-2-2-2 central pair spaced >= 28% apart horizontally
    const dmfOnly = centralMids.every((n) => n.slot.includes("DMF"));
    const yPos = dmfOnly ? 55 : 48;
    const leftFirst =
      centralMids[0].slot.startsWith("R") || centralMids[1].slot.startsWith("L")
        ? [centralMids[1], centralMids[0]]
        : [centralMids[0], centralMids[1]];
    leftFirst[0].vx = 35;
    leftFirst[0].vy = yPos;
    leftFirst[1].vx = 65;
    leftFirst[1].vy = yPos;
  }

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
  if (parts[0].endsWith(".") || parts[0].length === 1) {
    return parts.slice(1).join(" ");
  }
  const last = parts[parts.length - 1];
  const prev = parts[parts.length - 2];
  if (/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(last) && parts.length >= 2) {
    return `${prev} ${last}`;
  }
  if (/^(van|von|de|del|della|di|da|dos|el|al|st\.?)$/i.test(prev)) {
    return `${prev} ${last}`;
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

export function evaluatePlaystyleSynergy(startingXI = [], teamPlaystyle = "Long Ball Counter") {
  const byLine = {
    Defense: [],
    Midfield: [],
    Attack: [],
  };

  for (const p of startingXI) {
    const slot = canonicalSlot(p.position_slot);
    const entry = {
      slot,
      name: p.player_name,
      ovr: Number(p.overall_rating || 85),
      style: String(p.playstyle || "").toLowerCase(),
    };
    if (["LB", "LWB", "LCB", "CCB", "CB", "RCB", "RB", "RWB", "GK"].includes(slot)) {
      byLine.Defense.push(entry);
    } else if (["LDMF", "DMF", "RDMF", "LMF", "LCMF", "CMF", "RCMF", "RMF"].includes(slot)) {
      byLine.Midfield.push(entry);
    } else {
      byLine.Attack.push(entry);
    }
  }

  const avgOvr = (arr) =>
    arr.length ? arr.reduce((sum, p) => sum + p.ovr, 0) / arr.length : 86;

  const hasStyle = (arr, kw) => arr.some((p) => p.style.includes(kw));
  const countStyle = (arr, kw) => arr.filter((p) => p.style.includes(kw)).length;

  const cbs = byLine.Defense.filter((d) => d.slot.includes("CB"));
  const gk = byLine.Defense.find((d) => d.slot === "GK");
  const fullbacks = byLine.Defense.filter((d) => ["LB", "RB", "LWB", "RWB"].includes(d.slot));

  const hasBuildUpCb = hasStyle(cbs, "build up");
  const buildUpCount = countStyle(cbs, "build up");
  const hasDestroyerCb = hasStyle(cbs, "destroyer");
  const offFbCount = countStyle(fullbacks, "offensive full-back") + countStyle(fullbacks, "full-back finisher");
  const hasDefFb = hasStyle(fullbacks, "defensive full-back");
  const isOffGk = Boolean(gk && gk.style.includes("offensive goalkeeper"));
  const isDefGk = Boolean(gk && gk.style.includes("defensive goalkeeper"));

  const hasAnchorMan = hasStyle(byLine.Midfield, "anchor man");
  const hasOrchestrator = hasStyle(byLine.Midfield, "orchestrator");
  const hasBoxToBox = hasStyle(byLine.Midfield, "box-to-box");
  const hasHoleMid = hasStyle(byLine.Midfield, "hole player");
  const hasCreativeMid = hasStyle(byLine.Midfield, "creative playmaker");

  const hasGoalPoacher = hasStyle(byLine.Attack, "goal poacher");
  const hasFoxOrTarget =
    hasStyle(byLine.Attack, "fox in the box") || hasStyle(byLine.Attack, "target man");
  const hasWinger =
    hasStyle(byLine.Attack, "prolific winger") ||
    hasStyle(byLine.Attack, "roaming flank") ||
    hasStyle(byLine.Attack, "cross specialist");
  const hasLinkForward =
    hasStyle(byLine.Attack, "deep-lying forward") ||
    hasStyle(byLine.Attack, "creative playmaker") ||
    hasStyle(byLine.Attack, "classic no. 10") ||
    hasStyle(byLine.Attack, "roaming flank");

  let def = { delta: 0, status: "balanced", statusText: "posisi pas" };
  let mid = { delta: 0, status: "balanced", statusText: "posisi pas" };
  let att = { delta: 0, status: "balanced", statusText: "posisi pas" };

  if (teamPlaystyle === "Quick Counter") {
    if (isOffGk && hasBuildUpCb && hasDefFb) {
      def = { delta: 3, status: "optimal", statusText: "garis tinggi solid" };
    } else if (offFbCount >= 2 && isDefGk) {
      def = { delta: -5, status: "caution", statusText: "bek terlalu maju" };
    } else if (!isOffGk) {
      def = { delta: -3, status: "caution", statusText: "butuh sweeper GK" };
    } else {
      def = { delta: 0, status: "balanced", statusText: "garis tinggi aman" };
    }

    if (hasBoxToBox && (hasHoleMid || hasAnchorMan)) {
      mid = { delta: 3, status: "optimal", statusText: "pressing agresif" };
    } else if (hasHoleMid && hasAnchorMan) {
      mid = { delta: -1, status: "balanced", statusText: "butuh box-to-box" };
    } else {
      mid = { delta: -4, status: "caution", statusText: "pressing kurang" };
    }

    if (hasGoalPoacher && (hasWinger || hasHoleMid)) {
      att = { delta: 4, status: "optimal", statusText: "transisi kilat" };
    } else {
      att = { delta: -4, status: "caution", statusText: "butuh kecepatan" };
    }
  } else if (teamPlaystyle === "Possession Game") {
    if (buildUpCount >= 2 || (hasBuildUpCb && isOffGk)) {
      def = { delta: 3, status: "optimal", statusText: "build-up rapi" };
    } else if (hasBuildUpCb && hasDestroyerCb) {
      def = { delta: -2, status: "caution", statusText: "kurang build-up" };
    } else {
      def = { delta: -4, status: "caution", statusText: "kurang build-up" };
    }

    if ((hasCreativeMid || hasOrchestrator) && hasAnchorMan) {
      mid = { delta: 4, status: "optimal", statusText: "kontrol tempo" };
    } else if (hasCreativeMid || hasOrchestrator) {
      mid = { delta: 1, status: "balanced", statusText: "sirkulasi baik" };
    } else {
      mid = { delta: -4, status: "caution", statusText: "kurang pengatur" };
    }

    if (hasLinkForward && (hasCreativeMid || hasHoleMid) && !hasGoalPoacher) {
      att = { delta: 3, status: "optimal", statusText: "link-up tajam" };
    } else if (hasLinkForward) {
      att = { delta: -2, status: "balanced", statusText: "kurang link-up" };
    } else {
      att = { delta: -5, status: "caution", statusText: "terlalu vertikal" };
    }
  } else if (teamPlaystyle === "Out Wide") {
    if (offFbCount >= 2) {
      def = { delta: 3, status: "optimal", statusText: "overlap sayap kuat" };
    } else if (offFbCount === 1) {
      def = { delta: 1, status: "balanced", statusText: "overlap seimbang" };
    } else {
      def = { delta: -4, status: "caution", statusText: "kurang overlap" };
    }

    if ((hasCreativeMid || hasOrchestrator) && hasAnchorMan) {
      mid = { delta: 2, status: "optimal", statusText: "umpan diagonal pas" };
    } else {
      mid = { delta: -1, status: "balanced", statusText: "butuh pengumpan" };
    }

    if (hasFoxOrTarget && hasWinger) {
      att = { delta: 4, status: "optimal", statusText: "target umpan ideal" };
    } else if (hasWinger) {
      att = { delta: -4, status: "caution", statusText: "butuh target umpan" };
    } else {
      att = { delta: -6, status: "caution", statusText: "kurang winger" };
    }
  } else if (teamPlaystyle === "Long Ball") {
    if (hasBuildUpCb) {
      def = { delta: 1, status: "balanced", statusText: "umpan jauh aman" };
    } else {
      def = { delta: -3, status: "caution", statusText: "kurang build-up" };
    }

    if (hasBoxToBox || (hasHoleMid && hasAnchorMan)) {
      mid = { delta: hasBoxToBox ? 3 : -2, status: hasBoxToBox ? "optimal" : "caution", statusText: hasBoxToBox ? "bola kedua kuat" : "butuh bola kedua" };
    } else {
      mid = { delta: -4, status: "caution", statusText: "rawan bola kedua" };
    }

    if (hasFoxOrTarget) {
      att = { delta: 3, status: "optimal", statusText: "target udara kuat" };
    } else if (hasGoalPoacher) {
      att = { delta: -5, status: "caution", statusText: "butuh target udara" };
    } else {
      att = { delta: -6, status: "caution", statusText: "butuh target man" };
    }
  } else {
    // Default: Long Ball Counter
    if (hasBuildUpCb && hasDestroyerCb) {
      def = { delta: 2, status: "optimal", statusText: "posisi pas" };
    } else if (!hasBuildUpCb) {
      def = { delta: -4, status: "caution", statusText: "kurang build-up" };
    } else {
      def = { delta: 0, status: "balanced", statusText: "blok rendah aman" };
    }

    if (hasAnchorMan) {
      mid = { delta: 2, status: "optimal", statusText: "posisi pas" };
    } else {
      mid = { delta: -4, status: "caution", statusText: "rawan transisi" };
    }

    if (hasGoalPoacher && hasWinger) {
      att = { delta: 2, status: "optimal", statusText: "posisi pas" };
    } else {
      att = { delta: -3, status: "caution", statusText: "butuh kecepatan" };
    }
  }

  const clamp = (n) => Math.max(66, Math.min(98, Math.round(n)));
  return [
    { line: "Defense", score: clamp(avgOvr(byLine.Defense) + def.delta), status: def.status, statusText: def.statusText },
    { line: "Midfield", score: clamp(avgOvr(byLine.Midfield) + mid.delta), status: mid.status, statusText: mid.statusText },
    { line: "Attack", score: clamp(avgOvr(byLine.Attack) + att.delta), status: att.status, statusText: att.statusText },
  ];
}

export function deriveDynamicInstructions(startingXI = [], teamPlaystyle = "Long Ball Counter") {
  if (!startingXI.length) return [];

  const findBy = (predicate) => startingXI.find(predicate);
  const bySlot = (slots) =>
    startingXI.find((p) => slots.includes(canonicalSlot(p.position_slot)));

  const fastestForward =
    findBy((p) => String(p.playstyle || "").toLowerCase().includes("goal poacher")) ||
    findBy((p) => String(p.playstyle || "").toLowerCase().includes("prolific winger")) ||
    bySlot(["CF", "LCF", "RCF", "LWF", "RWF"]);

  const targetStriker =
    findBy((p) => {
      const s = String(p.playstyle || "").toLowerCase();
      return s.includes("fox in the box") || s.includes("target man");
    }) || bySlot(["CF", "LCF", "RCF"]);

  const holdingMid =
    findBy((p) => String(p.playstyle || "").toLowerCase().includes("anchor man")) ||
    bySlot(["DMF", "LDMF", "RDMF", "CMF", "LCMF", "RCMF"]);

  const centralCreator =
    findBy((p) => {
      const s = String(p.playstyle || "").toLowerCase();
      return s.includes("orchestrator") || s.includes("creative playmaker") || s.includes("anchor man");
    }) || bySlot(["DMF", "LCMF", "RCMF", "CMF", "AMF"]);

  const offensiveFullback =
    findBy((p) => {
      const slot = canonicalSlot(p.position_slot);
      const s = String(p.playstyle || "").toLowerCase();
      return ["LB", "RB", "LWB", "RWB"].includes(slot) && s.includes("offensive");
    }) || bySlot(["LB", "RB", "LWB", "RWB"]);

  const rightOffensiveFb =
    findBy((p) => canonicalSlot(p.position_slot) === "RB" && String(p.playstyle || "").toLowerCase().includes("offensive")) ||
    offensiveFullback;

  const instructions = [];
  const pushUnique = (instruction_type, player, reason) => {
    if (!player) return;
    if (instructions.some((i) => i.player_name.toLowerCase() === player.player_name.toLowerCase())) {
      return;
    }
    instructions.push({ instruction_type, player_name: player.player_name, reason });
  };

  if (teamPlaystyle === "Quick Counter") {
    pushUnique(
      "Counter Target",
      fastestForward,
      "Menjaga penyerang tercepat tetap siap menusuk segera setelah bola direbut tinggi."
    );
    pushUnique(
      "Defensive",
      offensiveFullback,
      "Menahan bek sayap ofensif agar tidak terlambat turun saat garis pertahanan tinggi diserang balik."
    );
  } else if (teamPlaystyle === "Possession Game") {
    pushUnique(
      "Anchoring",
      centralCreator || holdingMid,
      "Menjaga poros tengah tetap stabil sebagai pusat segitiga umpan pendek."
    );
    pushUnique(
      "Offensive",
      rightOffensiveFb,
      "Memberi lebar lapangan di sepertiga akhir untuk membongkar blok rendah lawan."
    );
  } else if (teamPlaystyle === "Out Wide") {
    pushUnique(
      "Offensive",
      rightOffensiveFb,
      "Mendorong overlap penuh di sisi sayap untuk suplai umpan silang ke kotak penalti."
    );
    pushUnique(
      "Anchoring",
      holdingMid,
      "Mengamankan koridor tengah saat kedua sisi sayap naik membantu serangan."
    );
  } else if (teamPlaystyle === "Long Ball") {
    pushUnique(
      "Counter Target",
      targetStriker || fastestForward,
      "Menjadi titik tuju umpan lambung langsung dan pemantul bola kedua."
    );
    pushUnique(
      "Defensive",
      holdingMid || offensiveFullback,
      "Menjaga bentuk pertahanan dan mengamankan pantulan bola kedua di tengah."
    );
  } else {
    // Long Ball Counter
    pushUnique(
      "Counter Target",
      fastestForward,
      "Tetap di garis depan untuk transisi vertikal kilat saat serangan balik."
    );
    pushUnique(
      "Anchoring",
      holdingMid,
      "Menjaga poros tengah di depan duet bek tengah agar transisi lawan terputus."
    );
  }

  return instructions;
}

export const FORMATION_OPTIONS = [
  { id: "4-3-3", label: "4-3-3", hint: "Segitiga tengah lebar & 2 winger", slots: ["GK", "LB", "LCB", "RCB", "RB", "DMF", "LCMF", "RCMF", "LWF", "RWF", "CF"] },
  { id: "4-2-1-3", label: "4-2-1-3", hint: "Double pivot aman + 1 AMF kreatif", slots: ["GK", "LB", "LCB", "RCB", "RB", "LDMF", "RDMF", "AMF", "LWF", "RWF", "CF"] },
  { id: "4-2-3-1", label: "4-2-3-1", hint: "Kontrol lini tengah & blok kompak", slots: ["GK", "LB", "LCB", "RCB", "RB", "LDMF", "RDMF", "LMF", "AMF", "RMF", "CF"] },
  { id: "3-5-2", label: "3-5-2", hint: "3 bek tengah, 2 wing-back & duet striker", slots: ["GK", "LCB", "CCB", "RCB", "LWB", "DMF", "LCMF", "RCMF", "RWB", "LCF", "RCF"] },
  { id: "4-4-2", label: "4-4-2", hint: "Klasik 2 striker & 4 gelandang sejajar", slots: ["GK", "LB", "LCB", "RCB", "RB", "LMF", "LCMF", "RCMF", "RMF", "LCF", "RCF"] },
];

export function remapStartingXIToFormation(startingXI = [], targetFormation = "4-3-3") {
  const tpl = FORMATION_OPTIONS.find((f) => f.id === targetFormation) || FORMATION_OPTIONS[0];
  if (!startingXI.length) return [];

  const pool = startingXI.map((p) => ({ ...p, _origSlot: canonicalSlot(p.position_slot) }));
  const used = new Set();

  const slotPrefs = {
    GK: ["GK"],
    LB: ["LB", "LWB", "CB", "LCB", "RB"],
    LWB: ["LWB", "LB", "LMF", "LWF", "RB"],
    LCB: ["LCB", "CB", "CCB", "RCB", "LB", "DMF"],
    CCB: ["CCB", "CB", "LCB", "RCB", "DMF"],
    RCB: ["RCB", "CB", "CCB", "LCB", "RB", "DMF"],
    RB: ["RB", "RWB", "CB", "RCB", "LB"],
    RWB: ["RWB", "RB", "RMF", "RWF", "LB"],
    DMF: ["DMF", "LDMF", "RDMF", "LCMF", "CMF", "CB"],
    LDMF: ["LDMF", "DMF", "LCMF", "CMF", "RDMF", "CB"],
    RDMF: ["RDMF", "DMF", "RCMF", "CMF", "LDMF", "CB"],
    LCMF: ["LCMF", "CMF", "AMF", "LDMF", "DMF", "LMF"],
    RCMF: ["RCMF", "CMF", "AMF", "RDMF", "DMF", "RMF"],
    AMF: ["AMF", "LAMF", "RAMF", "LCMF", "RCMF", "CMF", "SS", "CF"],
    LMF: ["LMF", "LWF", "LWB", "LCMF", "AMF", "LB"],
    RMF: ["RMF", "RWF", "RWB", "RCMF", "AMF", "RB"],
    LWF: ["LWF", "LMF", "SS", "CF", "LCF", "AMF"],
    RWF: ["RWF", "RMF", "SS", "CF", "RCF", "AMF"],
    CF: ["CF", "LCF", "RCF", "SS", "LWF", "RWF", "AMF"],
    LCF: ["LCF", "CF", "LWF", "SS", "RCF", "AMF"],
    RCF: ["RCF", "CF", "RWF", "SS", "LCF", "AMF"],
  };

  return tpl.slots.map((slot) => {
    const prefs = slotPrefs[slot] || [slot];
    let pickedIdx = -1;
    for (const pref of prefs) {
      pickedIdx = pool.findIndex((p, i) => !used.has(i) && p._origSlot === pref);
      if (pickedIdx !== -1) break;
    }
    if (pickedIdx === -1) {
      pickedIdx = pool.findIndex((_, i) => !used.has(i));
    }
    if (pickedIdx === -1) return null;
    used.add(pickedIdx);
    const { _origSlot, ...cleanPlayer } = pool[pickedIdx];
    return { ...cleanPlayer, position_slot: slot };
  }).filter(Boolean);
}

const SKILL_ADVICE_BY_STYLE = {
  "goal poacher": [
    { skill: "First-time Shot", reason: "Eksekusi sentuhan pertama instan saat menerima umpan terobosan." },
    { skill: "Double Touch", reason: "Membuka ruang tembak 1v1 cepat di tepi kotak penalti." },
    { skill: "Through Passing", reason: "Mempermudah kombinasi 1-2 balik ke winger yang ikut menusuk." },
    { skill: "Fighting Spirit", reason: "Menjaga akurasi tembakan meski mendapat body-check bek lawan." },
    { skill: "Outside Curler", reason: "Memperluas sudut finishing tanpa tergantung kaki lemah." },
  ],
  "fox in the box": [
    { skill: "First-time Shot", reason: "Memaksimalkan peluang bola pantul dan umpan tarik di kotak 6 yard." },
    { skill: "Aerial Superiority", reason: "Dominasi duel sundulan pada skema Out Wide dan tendangan sudut." },
    { skill: "Acrobatic Finishing", reason: "Menyelesaikan umpan silang sulit dalam posisi badan tidak ideal." },
    { skill: "One-touch Pass", reason: "Memantulkan bola cepat ke Hole Player atau winger dari garis depan." },
    { skill: "Super-sub", reason: "Menaikkan performa fisik & finishing drastis jika masuk babak kedua." },
  ],
  "prolific winger": [
    { skill: "Double Touch", reason: "Senjata utama melewati bek sayap pada situasi isolasi 1v1." },
    { skill: "Pinpoint Crossing", reason: "Menghasilkan umpan silang tajam melengkung ke kotak penalti." },
    { skill: "One-touch Pass", reason: "Mempercepat kombinasi segitiga di sisi sayap sebelum bek menutup." },
    { skill: "Long-Range Curled", reason: "Ancaman cut-inside melengkung ke tiang jauh saat ruang terbuka." },
    { skill: "Outside Curler", reason: "Umpan silang dan tembakan akurat dari sisi kaki dominan." },
  ],
  "roaming flank": [
    { skill: "Long-Range Curled", reason: "Memaksimalkan tembakan melengkung usai menusuk ke half-space." },
    { skill: "Double Touch", reason: "Transisi cepat dari garis tepi masuk ke jalur tembak tengah." },
    { skill: "Through Passing", reason: "Menyuplai umpan terobosan pendek ke striker Goal Poacher." },
    { skill: "First-time Shot", reason: "Menyelesaikan umpan switch diagonal langsung tanpa kontrol lama." },
    { skill: "One-touch Pass", reason: "Menjaga tempo kombinasi cepat di area padat depan kotak penalti." },
  ],
  "hole player": [
    { skill: "First-time Shot", reason: "Kritis untuk menyelesaikan tusukan lini kedua ke dalam kotak penalti." },
    { skill: "Double Touch", reason: "Melewati DMF lawan di ruang sempit Zone 14." },
    { skill: "Through Passing", reason: "Membelah garis bek tengah lawan untuk striker utama." },
    { skill: "One-touch Pass", reason: "Menjaga aliran 1-2 kilat tanpa kehilangan momentum serangan." },
    { skill: "Fighting Spirit", reason: "Menahan kelelahan stamina agar tusukan menit akhir tetap tajam." },
  ],
  "creative playmaker": [
    { skill: "Through Passing", reason: "Mempertajam akurasi umpan terobosan mendatar maupun lambung." },
    { skill: "One-touch Pass", reason: "Keluar dari tekanan pressing tinggi hanya dalam satu sentuhan." },
    { skill: "Double Touch", reason: "Menciptakan sudut umpan baru saat dikawal ketat gelandang lawan." },
    { skill: "Weighted Pass", reason: "Mengatur back-spin umpan jauh agar mudah dikontrol penyerang." },
    { skill: "Long-Range Shooting", reason: "Menghukum lawan yang terlalu dalam menjaga kotak penalti." },
  ],
  "box-to-box": [
    { skill: "Interception", reason: "Memutus jalur umpan lawan saat naik turun membantu pressing." },
    { skill: "One-touch Pass", reason: "Mempercepat transisi dari rebut bola ke serangan balik." },
    { skill: "Through Passing", reason: "Membuka jalur lari winger dan CF saat transisi cepat." },
    { skill: "Fighting Spirit", reason: "Menjaga konsistensi akurasi meski stamina terkuras di babak kedua." },
    { skill: "Blocker", reason: "Menutup tembakan jarak jauh lawan di depan kotak penalti." },
  ],
  orchestrator: [
    { skill: "One-touch Pass", reason: "Menjaga sirkulasi bola tetap mulus di bawah tekanan tinggi." },
    { skill: "Through Passing", reason: "Meluncurkan umpan diagonal pemecah blok dari area dalam." },
    { skill: "Interception", reason: "Membantu membaca dan memotong serangan balik tengah." },
    { skill: "Weighted Pass", reason: "Presisi kontrol umpan panjang ke sisi sayap kosong." },
    { skill: "Blocker", reason: "Perlindungan tambahan saat ikut mengawal transisi lawan." },
  ],
  "anchor man": [
    { skill: "Interception", reason: "Wajib dimiliki poros tengah untuk memotong umpan terobosan lurus." },
    { skill: "Blocker", reason: "Meningkatkan jangkauan blokir tembakan dan umpan potong di Zone 14." },
    { skill: "Aerial Superiority", reason: "Memenangkan duel udara dari tendangan gawang dan bola kedua." },
    { skill: "One-touch Pass", reason: "Mengalirkan bola aman ke depan begitu berhasil merebut penguasaan." },
    { skill: "Track Back", reason: "Respons lebih agresif mengejar gelandang serang lawan di belakang." },
  ],
  "build up": [
    { skill: "Interception", reason: "Memotong umpan terobosan ke belakang garis pertahanan." },
    { skill: "Blocker", reason: "Memperbesar area blok tembakan di dalam kotak penalti." },
    { skill: "Aerial Superiority", reason: "Mengamankan duel udara melawan penyerang target berpostur tinggi." },
    { skill: "Man Marking", reason: "Menempel ketat pergerakan striker agar tidak bebas menerima bola." },
    { skill: "One-touch Pass", reason: "Mencegah kehilangan bola fatal saat lawan melakukan pressing depan." },
  ],
  destroyer: [
    { skill: "Blocker", reason: "Menutup jalur tembakan ketika melakukan duel agresif ke depan." },
    { skill: "Interception", reason: "Memperkuat tingkat keberhasilan tekel antisipasi di garis tengah." },
    { skill: "Aerial Superiority", reason: "Menang duel fisik udara pada skema umpan silang dan set-piece." },
    { skill: "Sliding Tackle", reason: "Opsi penyelamatan terakhir yang bersih saat mengejar striker cepat." },
    { skill: "Acrobatic Clearance", reason: "Sapu bersih cepat dari posisi badan terjatuh di kotak penalti." },
  ],
  "offensive full-back": [
    { skill: "Pinpoint Crossing", reason: "Memaksimalkan efektivitas overlap dengan umpan silang presisi." },
    { skill: "Interception", reason: "Memutus umpan sayap lawan saat kembali ke posisi bertahan." },
    { skill: "Blocker", reason: "Menutup upaya cut-inside dan umpan tarik winger lawan." },
    { skill: "Through Passing", reason: "Menghubungkan jalur lari winger di koridor garis tepi." },
    { skill: "Fighting Spirit", reason: "Menjaga tenaga sprint naik-turun sepanjang laga." },
  ],
  "defensive full-back": [
    { skill: "Man Marking", reason: "Mengunci winger cepat lawan agar tidak leluasa berduel 1v1." },
    { skill: "Interception", reason: "Membaca umpan diagonal lawan yang diarahkan ke sisi sayap." },
    { skill: "Blocker", reason: "Memblok tembakan melengkung dan umpan tarik di tiang jauh." },
    { skill: "Aerial Superiority", reason: "Mengamankan duel sundulan tiang jauh dari umpan silang lawan." },
    { skill: "One-touch Pass", reason: "Distribusi awal cepat keluar dari tekanan di sisi lapangan." },
  ],
  goalkeeper: [
    { skill: "GK Low Punt", reason: "Meluncurkan serangan balik cepat mendatar langsung ke lini depan." },
    { skill: "GK Long Throw", reason: "Memulai transisi cepat lewat lemparan akurat ke gelandang sayap." },
    { skill: "GK Penalty Saver", reason: "Meningkatkan refleks penyelamatan pada momen penalti krusial." },
    { skill: "GK High Punt", reason: "Opsi distribusi jauh ke striker target saat lawan pressing penuh." },
    { skill: "Fighting Spirit", reason: "Menjaga ketenangan antisipasi tembakan beruntun di menit akhir." },
  ],
};

export function getRecommendedSkills(playstyle = "", position = "") {
  const s = String(playstyle || "").toLowerCase();
  const pos = canonicalSlot(position);
  if (pos === "GK" || s.includes("goalkeeper")) return SKILL_ADVICE_BY_STYLE.goalkeeper;
  for (const [key, list] of Object.entries(SKILL_ADVICE_BY_STYLE)) {
    if (s.includes(key)) return list;
  }
  if (["CB", "LCB", "RCB"].includes(pos)) return SKILL_ADVICE_BY_STYLE["build up"];
  if (["LB", "RB", "LWB", "RWB"].includes(pos)) return SKILL_ADVICE_BY_STYLE["offensive full-back"];
  if (pos === "DMF") return SKILL_ADVICE_BY_STYLE["anchor man"];
  if (["CMF", "AMF"].includes(pos)) return SKILL_ADVICE_BY_STYLE["hole player"];
  if (["LWF", "RWF"].includes(pos)) return SKILL_ADVICE_BY_STYLE["prolific winger"];
  return SKILL_ADVICE_BY_STYLE["goal poacher"];
}
