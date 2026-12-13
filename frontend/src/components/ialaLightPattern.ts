// Reads an IALA light code, such as "Q(6)+LFl" or "Fl(2) R", into the timing
// of its flashes. Shared by the light builder on the IALA page and the quizzes.

export interface BuilderPattern {
  notation: string;
  name: string;
  color: string;
  colorLabel: string;
  period: number;
  pulses: Array<{ start: number; end: number }>;
  steady?: boolean;
}

const builderColors: Record<
  string,
  Pick<BuilderPattern, "color" | "colorLabel">
> = {
  R: { color: "#ef4444", colorLabel: "punainen" },
  G: { color: "#22c55e", colorLabel: "vihreä" },
  Y: { color: "#f59e0b", colorLabel: "keltainen" },
  W: { color: "#f8fafc", colorLabel: "valkoinen" },
};

function quickPulses(count: number, includeLongFlash = false) {
  const pulses = Array.from({ length: count }, (_, index) => ({
    start: index,
    end: index + 0.3,
  }));

  if (includeLongFlash) {
    pulses.push({ start: count, end: count + 2 });
  }

  return pulses;
}

function groupedPulses(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    start: index * 0.8,
    end: index * 0.8 + 0.4,
  }));
}

function combinedGroupedPulses(firstGroup: number, secondGroup: number) {
  const secondGroupStart = firstGroup * 0.8 + 1.2;

  return [
    ...groupedPulses(firstGroup),
    ...groupedPulses(secondGroup).map((pulse) => ({
      start: pulse.start + secondGroupStart,
      end: pulse.end + secondGroupStart,
    })),
  ];
}

export function parseLightPattern(value: string): BuilderPattern | null {
  const normalized = value.trim().toUpperCase().replace(/\s+/g, " ");
  const colorMatch = normalized.match(/\s+(R|G|Y|W)$/);
  const notation = (colorMatch
    ? normalized.slice(0, colorMatch.index).trim()
    : normalized
  ).replace(/\s/g, "");
  const color = colorMatch
    ? builderColors[colorMatch[1]]
    : builderColors.W;
  const base = { ...color, pulses: [] as Array<{ start: number; end: number }> };

  if (notation === "F") {
    return {
      ...base,
      notation: "F",
      name: "Kiinteä",
      period: 1,
      steady: true,
    };
  }

  if (notation === "ISO") {
    return {
      ...base,
      notation: "Iso",
      name: "Tasarytmivalo",
      period: 2,
      pulses: [{ start: 0, end: 1 }],
    };
  }

  if (notation === "OC") {
    return {
      ...base,
      notation: "Oc",
      name: "Katkovalo",
      period: 3,
      pulses: [{ start: 0, end: 2.25 }],
    };
  }

  if (notation === "LFL") {
    return {
      ...base,
      notation: "LFl",
      name: "Kestovilkku",
      period: 10,
      pulses: [{ start: 0, end: 2 }],
    };
  }

  if (notation === "MO(A)") {
    return {
      ...base,
      notation: "Mo(A)",
      name: "Morsekoodi A",
      period: 6,
      pulses: [
        { start: 0, end: 0.5 },
        { start: 1, end: 2.5 },
      ],
    };
  }

  const combinedQuickMatch = notation.match(/^Q\((\d{1,2})\)\+LFL$/);
  if (combinedQuickMatch) {
    const count = Number(combinedQuickMatch[1]);

    if (count < 1 || count > 12) {
      return null;
    }

    return {
      ...base,
      notation: `Q(${count})+LFl`,
      name: `${count} pikavilkkua ja kestovilkku`,
      period: count <= 3 ? 10 : 15,
      pulses: quickPulses(count, true),
    };
  }

  const quickMatch = notation.match(/^Q(?:\((\d{1,2})\))?$/);
  if (quickMatch) {
    const count = quickMatch[1] ? Number(quickMatch[1]) : 1;

    if (count < 1 || count > 12) {
      return null;
    }

    const period =
      count === 1 ? 1 : count === 3 ? 10 : count >= 6 ? 15 : count * 2;
    return {
      ...base,
      notation: count === 1 ? "Q" : `Q(${count})`,
      name: count === 1 ? "Jatkuva pikavilkku" : `Ryhmäpikavilkku (${count})`,
      period,
      pulses: quickPulses(count),
    };
  }

  const combinedFlashMatch = notation.match(/^FL\((\d{1,2})\+(\d{1,2})\)$/);
  if (combinedFlashMatch) {
    const firstGroup = Number(combinedFlashMatch[1]);
    const secondGroup = Number(combinedFlashMatch[2]);

    if (
      firstGroup < 1 ||
      firstGroup > 12 ||
      secondGroup < 1 ||
      secondGroup > 12
    ) {
      return null;
    }

    return {
      ...base,
      notation: `Fl(${firstGroup}+${secondGroup})`,
      name: `Yhdistetty ryhmävilkkuvalo (${firstGroup}+${secondGroup})`,
      period: Math.max(7, (firstGroup + secondGroup) * 2 + 1),
      pulses: combinedGroupedPulses(firstGroup, secondGroup),
    };
  }

  const flashMatch = notation.match(/^FL(?:\((\d{1,2})\))?$/);
  if (flashMatch) {
    const count = flashMatch[1] ? Number(flashMatch[1]) : 1;

    if (count < 1 || count > 12) {
      return null;
    }

    return {
      ...base,
      notation: count === 1 ? "Fl" : `Fl(${count})`,
      name: count === 1 ? "Vilkkuvalo" : `Ryhmävilkkuvalo (${count})`,
      period: count === 1 ? 3 : count === 2 ? 5 : Math.max(7, count * 2),
      pulses: groupedPulses(count),
    };
  }

  return null;
}

/** CSS keyframe steps that switch the light on for each pulse of the pattern. */
export function lightPatternKeyframes(pattern: BuilderPattern): string {
  if (pattern.steady) return "";

  return pattern.pulses
    .map((pulse) => {
      const start = (pulse.start / pattern.period) * 100;
      const end = (pulse.end / pattern.period) * 100;
      const off = Math.min(end + 0.01, 99.99);
      const beforeStart =
        pulse.start === 0
          ? ""
          : `${Math.max(start - 0.01, 0).toFixed(3)}% { opacity: 0.04; transform: scale(0.92); }`;

      return `${beforeStart}
          ${start.toFixed(3)}% { opacity: 1; transform: scale(1); }
          ${end.toFixed(3)}% { opacity: 1; transform: scale(1); }
          ${off.toFixed(3)}% { opacity: 0.04; transform: scale(0.92); }`;
    })
    .join("\n");
}
