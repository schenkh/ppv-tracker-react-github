// Starter themes that fit most consumer apps. `init` copies them into a new profile;
// replace or extend them once you have read what the reviews actually say.
export const DEFAULT_THEMES = [
  { id: 'wish', label: 'Wishes and missing features', pattern: "\\b(i wish|wish (it|there|you|they|i)|would be (nice|great|cool|helpful) if|please add|needs? (a|an|to have|more)|missing|if only)\\b" },
  { id: 'switch', label: 'Switching from or to another app', pattern: "\\b(switch(ed|ing) (from|to)|moved (from|to)|came from|instead of|better than|compared to|went back to|looking for (an )?alternative)\\b" },
  { id: 'leave', label: 'Reasons people quit', pattern: "\\b(uninstall|delet(ed|ing) (the|this) app|cancel(l?ed|l?ing)? (my|the)? ?(subscription|trial)|stopped using|gave up|not worth)\\b" },
  { id: 'price', label: 'Price and paywall complaints', pattern: "\\b(paywall|too expensive|overpriced|money grab|have to pay|pay (just )?to|behind a pay|free trial|subscription)\\b[^.]{0,80}\\b(ridiculous|useless|disappoint|can't afford|cannot afford|greedy|scam|annoying|forced|trick)" },
  { id: 'broken', label: 'Things that break', pattern: "\\b(crash(es|ed|ing)?|freez(es|ing)|froze|won't (open|load|sync|save)|doesn't (work|sync|save|load)|lost (all )?my (data|entries|progress)|bug(s|gy)?)\\b" },
  { id: 'love', label: 'What people praise', pattern: "\\b(i love (that|how)|love that|best part|my favou?rite (thing|feature|part)|the reason i|game ?changer|exactly what i (needed|was looking for))\\b" },
  { id: 'found', label: 'How they found the app', pattern: "\\b(recommended (by|to me)|(saw|found|heard about) (it|this|the app) (on|in|from|through)|my (friend|doctor|therapist|coach|teacher|trainer) (told|recommended|suggested)|tiktok|instagram|youtube|reddit)\\b" },
  { id: 'effort', label: 'Too complicated or too much effort', pattern: "\\b(too (complicated|confusing|many steps|much work|overwhelming)|overwhelm(ed|ing)|hard to (use|navigate|figure out|understand)|takes too long|not intuitive|clunky)\\b" },
];
