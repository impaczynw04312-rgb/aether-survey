// Signal events: three moments in a survey where the sector answers back and the
// captain must choose. Each event fires once, when the charted count reaches its
// trigger, and every option trades one resource against another — fuel against
// hull, Aether against oxygen, score against safety — so a discovery changes the
// next route decision instead of only adding points. The world owns when an event
// fires and applies the chosen option; this file is the catalogue of events, the
// choice arithmetic, and the surveyor grade the victory catalogue awards.

/** One signal event: a title, a line of fiction, and two options with plain costs. */
export const SIGNAL_EVENTS = [
  {
    id: 'distress-beacon',
    triggerAt: 2,
    title: '⚠ DISTRESS BEACON',
    body: 'A survey drone from an older expedition is tumbling nearby, still pinging. Its tanks and its Aether cell are both intact — you can take one.',
    options: [
      { label: 'Board the drone', detail: '+18 fuel · hull −8 (debris field)', fuel: 18, hull: -8, log: 'Boarded the lost drone: +18 fuel, hull scraped −8.' },
      { label: 'Strip its Aether cell', detail: '+3 ◆ Aether (+75 pts) · O₂ −10 (EVA)', crystals: 3, score: 75, oxygen: -10, log: 'Stripped the drone’s Aether cell: +3 ◆, EVA cost O₂ −10.' },
    ],
  },
  {
    id: 'solar-storm',
    triggerAt: 5,
    title: '☀ SOLAR STORM FRONT',
    body: 'Aether Prime flares. A charged front will cross the sector in minutes — ride it for the readings, or spend fuel on shields and repairs.',
    options: [
      { label: 'Ride the storm for data', detail: '+150 pts · hull −12', score: 150, hull: -12, log: 'Rode the solar storm: priceless readings +150 pts, hull −12.' },
      { label: 'Shields up, patch the hull', detail: 'fuel −10 · hull +16', fuel: -10, hull: 16, log: 'Weathered the storm behind shields: fuel −10, hull patched +16.' },
    ],
  },
  {
    id: 'aether-bloom',
    triggerAt: 7,
    title: '◆ AETHER BLOOM',
    body: 'Raw Aether is crystallising in open space, a brief bloom off the Rift’s wake. Harvesting means burning fuel to hold station inside it.',
    options: [
      { label: 'Harvest the bloom', detail: '+4 ◆ Aether (+100 pts) · fuel −8', crystals: 4, score: 100, fuel: -8, log: 'Harvested the Aether bloom: +4 ◆, station-keeping fuel −8.' },
      { label: 'Chart it from afar', detail: '+180 pts · O₂ −8 (long watch)', score: 180, oxygen: -8, log: 'Charted the bloom from afar: +180 pts, long watch O₂ −8.' },
    ],
  },
];

/** The signal event that fires when `charted` bodies are charted, or null. */
export function signalEventAt(charted) {
  return SIGNAL_EVENTS.find((event) => event.triggerAt === charted) || null;
}

/**
 * Apply one option of a signal event to the world state: resources clamp to their
 * gauges, crystals and score land in the survey totals, and the log line the
 * discovery log should show is returned. Costs can strand or break the ship —
 * the caller checks the gauges afterwards, exactly as after a burn.
 */
export function applySignalChoice(state, event, optionIndex) {
  const option = event.options[optionIndex] || event.options[0];
  if (option.fuel) state.fuel = Math.min(100, Math.max(0, state.fuel + option.fuel));
  if (option.oxygen) state.oxygen = Math.min(100, Math.max(0, state.oxygen + option.oxygen));
  if (option.hull) state.hull = Math.min(100, Math.max(0, state.hull + option.hull));
  if (option.crystals) state.crystalsCollected += option.crystals;
  if (option.score) {
    state.score += option.score;
    state.scoreParts.events += option.score;
  }
  return option.log;
}

/** Would this option leave every gauge above zero? The autopilot's safety check. */
export function signalChoiceIsSafe(state, event, optionIndex) {
  const option = event.options[optionIndex];
  if (!option) return false;
  return (
    state.fuel + (option.fuel || 0) > 2 &&
    state.oxygen + (option.oxygen || 0) > 2 &&
    state.hull + (option.hull || 0) > 2
  );
}

/**
 * The surveyor grade on the victory catalogue: S for a fast, rich, fuel-thrifty
 * survey down to C for one that only just made it home. Score already folds in
 * the fuel bonus, so the grade mostly reads the score, with time as the tiebreak
 * a captain feels.
 */
export function surveyorGrade(score, seconds) {
  if (score >= 3300 && seconds <= 60) return { letter: 'S', title: 'Master Surveyor' };
  if (score >= 2800) return { letter: 'A', title: 'Senior Surveyor' };
  if (score >= 2200) return { letter: 'B', title: 'Surveyor' };
  return { letter: 'C', title: 'Junior Surveyor' };
}
