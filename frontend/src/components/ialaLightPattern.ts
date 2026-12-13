// Reads an IALA light code, such as "Pv(6)+KV" or "V(2) P", into the timing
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
  P: { color: "#ef4444", colorLabel: "punainen" },
  V: { color: "#22c55e", colorLabel: "vihreä" },
  K: { color: "#f59e0b", colorLabel: "keltainen" },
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
  const colorMatch = normalized.match(/\s+(P|V|K)$/);
  const notation = (colorMatch
    ? normalized.slice(0, colorMatch.index).trim()
    : normalized
  ).replace(/\s/g, "");
  const color = colorMatch
    ? builderColors[colorMatch[1]]
    : { color: "#f8fafc", colorLabel: "valkoinen" };
  const base = { ...color, pulses: [] as Array<{ start: number; end: number }> };

  if (notation === "KI") {
    return {
      ...base,
      notation: "Ki",
      name: "Kiinteä",
      period: 1,
      steady: true,
    };
  }

  if (notation === "T") {
    return {
      ...base,
      notation: "T",
      name: "Tasarytmivalo",
      period: 2,
      pulses: [{ start: 0, end: 1 }],
    };
  }

  if (notation === "KA") {
    return {
      ...base,
      notation: "Ka",
      name: "Katkovalo",
      period: 3,
      pulses: [{ start: 0, end: 2.25 }],
    };
  }

  if (notation === "KV") {
    return {
      ...base,
      notation: "KV",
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

  const combinedQuickMatch = notation.match(/^PV\((\d{1,2})\)\+KV$/);
  if (combinedQuickMatch) {
    const count = Number(combinedQuickMatch[1]);

    if (count < 1 || count > 12) {
      return null;
    }

    return {
      ...base,
      notation: `Pv(${count})+KV`,
      name: `${count} pikavilkkua ja kestovilkku`,
      period: count <= 3 ? 10 : 15,
      pulses: quickPulses(count, true),
    };
  }

  const quickMatch = notation.match(/^PV(?:\((\d{1,2})\))?$/);
  if (quickMatch) {
    const count = quickMatch[1] ? Number(quickMatch[1]) : 1;

    if (count < 1 || count > 12) {
      return null;
    }

    const period =
      count === 1 ? 1 : count === 3 ? 10 : count >= 6 ? 15 : count * 2;
    return {
      ...base,
      notation: count === 1 ? "Pv" : `Pv(${count})`,
      name: count === 1 ? "Jatkuva pikavilkku" : `Ryhmäpikavilkku (${count})`,
      period,
      pulses: quickPulses(count),
    };
  }

  const combinedFlashMatch = notation.match(/^V\((\d{1,2})\+(\d{1,2})\)$/);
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
      notation: `V(${firstGroup}+${secondGroup})`,
      name: `Yhdistetty ryhmävilkkuvalo (${firstGroup}+${secondGroup})`,
      period: Math.max(7, (firstGroup + secondGroup) * 2 + 1),
      pulses: combinedGroupedPulses(firstGroup, secondGroup),
    };
  }

  const flashMatch = notation.match(/^V(?:\((\d{1,2})\))?$/);
  if (flashMatch) {
    const count = flashMatch[1] ? Number(flashMatch[1]) : 1;

    if (count < 1 || count > 12) {
      return null;
    }

    return {
      ...base,
      notation: count === 1 ? "V" : `V(${count})`,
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
