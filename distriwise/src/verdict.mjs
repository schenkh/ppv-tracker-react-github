// The verdict: for one channel, say keep going, continue, change or stop, and why.
//
// A test is fixed before it starts: a time box (weeks), a minimum output (min_placements)
// and a threshold (min_installs). The first miss gives "change" with the stage to fix;
// a miss after a change gives "stop".

export const DEFAULT_RULES = {
  weeks: 3,
  min_placements: 9,
  min_installs: 5,
  min_reach_per_placement: 50,
  min_week2_retention: 0.3,
};

const DAY = 24 * 60 * 60 * 1000;

/**
 * channel: { id, name, start, rules, changes: [{ date, what }] }
 * totals:  output of totalsByChannel()[channel.id], or undefined when nothing is logged
 * today:   ISO date string
 */
export function verdictFor(channel, totals, appRules = {}, today = new Date().toISOString().slice(0, 10)) {
  const rules = { ...DEFAULT_RULES, ...appRules, ...(channel.rules || {}) };
  const base = { channel: channel.id, name: channel.name || channel.id, rules };

  if (!totals || (totals.placements === 0 && totals.installs_tracked + totals.installs_self_reported === 0)) {
    return { ...base, verdict: 'not started', reason: 'Nothing logged for this channel yet.', evidence: 'none' };
  }

  const start = channel.start || totals.firstDate;
  const daysRun = start ? Math.floor((Date.parse(today) - Date.parse(start)) / DAY) : 0;
  const timeUp = daysRun >= rules.weeks * 7;

  // Tracked links and the in-app question count the same people, so take the larger, never the sum.
  const installs = Math.max(totals.installs_tracked, totals.installs_self_reported);
  const evidence = installs === 0 ? 'none' : totals.installs_tracked >= totals.installs_self_reported ? 'tracked' : 'self-reported';
  const hours = totals.minutes / 60;
  const facts = {
    ...base, evidence, installs, placements: totals.placements, daysRun,
    installsPerHour: hours > 0 ? installs / hours : null,
    retention: totals.hasRetention && installs > 0 ? totals.active_week2 / installs : null,
  };

  if (installs >= rules.min_installs) {
    if (facts.retention !== null && facts.retention < rules.min_week2_retention) {
      return {
        ...facts, verdict: 'change', stage: 'retention',
        reason: `${installs} installs, but only ${pct(facts.retention)} still active in week 2 (need ${pct(rules.min_week2_retention)}).`,
        change: 'The channel brings people who do not stay. Try a different audience in this channel, or fix what makes them leave before sending more.',
      };
    }
    return {
      ...facts, verdict: 'continue',
      reason: `${installs} installs against a threshold of ${rules.min_installs}` +
        (facts.retention !== null ? `, ${pct(facts.retention)} still active in week 2.` : '. Week 2 retention not recorded yet.'),
    };
  }

  if (totals.placements < rules.min_placements) {
    return {
      ...facts, verdict: 'keep going',
      reason: `${totals.placements} of ${rules.min_placements} placements done` +
        (timeUp ? `, and the ${rules.weeks}-week box has run out. Too little output to judge the channel; finish the placements.` : '. Too early to judge.'),
    };
  }

  if (!timeUp) {
    return { ...facts, verdict: 'keep going', reason: `Placements are done; results need time. Day ${daysRun} of ${rules.weeks * 7}.` };
  }

  const changes = (channel.changes || []).length;
  if (changes >= 1) {
    return {
      ...facts, verdict: 'stop',
      reason: `${installs} installs against a threshold of ${rules.min_installs}, after ${changes} change${changes > 1 ? 's' : ''}. Move the time to another channel.`,
    };
  }

  return { ...facts, verdict: 'change', ...diagnose(totals, rules), reason: `${installs} installs against a threshold of ${rules.min_installs} after ${totals.placements} placements.` };
}

// Finds the first stage where people drop out, which is the one thing to change.
function diagnose(t, rules) {
  if (t.reach / Math.max(t.placements, 1) < rules.min_reach_per_placement) {
    return { stage: 'reach', change: 'Hardly anyone saw it. Change the hook or the place.' };
  }
  if (t.page_views === 0) {
    return { stage: 'ask', change: 'People saw it and nobody clicked through. Change the call to action, or check that links are allowed there.' };
  }
  return { stage: 'store page', change: 'People reached the page and did not install. Change the screenshots and the first line.' };
}

const pct = (x) => `${Math.round(x * 100)}%`;

/** Verdicts for every channel in the profile, best installs-per-hour first. */
export function verdictsFor(profile, totals, today) {
  return (profile.channels || [])
    .map((c) => verdictFor(c, totals[c.id], profile.rules, today))
    .sort((a, b) => (b.installsPerHour ?? -1) - (a.installsPerHour ?? -1));
}
