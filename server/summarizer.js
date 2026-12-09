const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'to', 'in', 'of', 'for', 'it', 'that',
  'this', 'with', 'as', 'are', 'was', 'be', 'by', 'or', 'we', 'you', 'i', 'they', 'he', 'she',
  'our', 'your', 'my', 'their', 'from', 'will', 'can', 'have', 'has', 'had', 'do', 'does', 'did',
  'but', 'not', 'if', 'so', 'all', 'just', 'like', 'about', 'what', 'when', 'how', 'let', 'us',
  'yes', 'no', 'yeah', 'okay', 'ok', 'well', 'also', 'very', 'more', 'some', 'need', 'would',
  'should', 'could', 'going', 'think', 'know', 'make', 'get', 'there', 'here', 'then', 'than',
]);

const DECISION_PATTERNS = [
  /\b(decided|agreed|approved|confirmed|finalize[ds]?|settled on|going with|go with|consensus|resolved)\b/i,
  /\b(we will use|let'?s use|let us use|we'?ll stick with|plan is to)\b/i,
];

const ACTION_PATTERNS = [
  /\b(i'?ll|i will|we need to|we should|can you|could you|please|action item|follow up|todo|to-do)\b/i,
  /\b(will send|will update|will create|will share|will review|will schedule|will fix|will prepare|by tomorrow|by friday|by monday|next week)\b/i,
];

function formatDurationHuman(seconds) {
  const s = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

function extractTopics(lines) {
  const freq = new Map();
  for (const line of lines) {
    const tokens = line
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 4 && !STOP_WORDS.has(t));
    for (let i = 0; i < tokens.length; i++) {
      const word = tokens[i];
      freq.set(word, (freq.get(word) || 0) + 1);
      if (i + 1 < tokens.length) {
        const bigram = `${word} ${tokens[i + 1]}`;
        freq.set(bigram, (freq.get(bigram) || 0) + 1.4);
      }
    }
  }
  const ranked = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([term]) => term.replace(/\b\w/g, (c) => c.toUpperCase()));

  const selected = [];
  for (const candidate of ranked) {
    if (selected.some((s) => s.includes(candidate) || candidate.includes(s))) continue;
    selected.push(candidate);
    if (selected.length >= 5) break;
  }
  return selected.length > 0 ? selected : ['General Discussion'];
}

export function generateLocalSummary({
  title = 'MeetSphere Meeting',
  transcript = [],
  chatMessages = [],
  participants = [],
  durationSeconds = 0,
}) {
  const cleanTranscript = (transcript || []).filter((t) => t?.text && t.text.trim().length > 0);
  const cleanChat = (chatMessages || []).filter((m) => m?.text && m.text.trim().length > 0);

  const allEntries = [
    ...cleanTranscript.map((t) => ({ speaker: t.speakerName || 'Participant', text: t.text.trim() })),
    ...cleanChat.map((m) => ({ speaker: m.senderName || 'Participant', text: m.text.trim() })),
  ];

  const uniqueSpeakers = Array.from(
    new Set([
      ...participants.map((p) => (typeof p === 'string' ? p : p.name)).filter(Boolean),
      ...allEntries.map((e) => e.speaker),
    ])
  );

  if (allEntries.length === 0) {
    return {
      overview: `Session "${title}" ran for ${formatDurationHuman(durationSeconds)} with ${
        uniqueSpeakers.length || 1
      } participant(s). Enable Live Captions or use Chat during the meeting to generate detailed AI topic extraction, decisions, and action items.`,
      topics: ['Session Overview'],
      decisions: ['No explicit decisions were captured in captions or chat.'],
      actionItems: ['Turn on Live Captions (CC) during future sessions for automated action item tracking.'],
      speakerHighlights: uniqueSpeakers.map((name) => ({ name, contributions: 0 })),
      generatedAt: new Date().toISOString(),
      engine: 'MeetSphere Intelligence',
    };
  }

  const topics = extractTopics(allEntries.map((e) => e.text));
  const decisions = [];
  const actionItems = [];

  for (const entry of allEntries) {
    const sentences = entry.text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 8);

    for (const sentence of sentences) {
      if (DECISION_PATTERNS.some((re) => re.test(sentence)) && decisions.length < 6) {
        const formatted = `${sentence.replace(/[.]+$/, '')}.`;
        if (!decisions.includes(formatted)) decisions.push(formatted);
      }
      if (ACTION_PATTERNS.some((re) => re.test(sentence)) && actionItems.length < 8) {
        const formatted = `${entry.speaker}: ${sentence.replace(/[.]+$/, '')}.`;
        if (!actionItems.includes(formatted)) actionItems.push(formatted);
      }
    }
  }

  if (decisions.length === 0 && allEntries.length > 0) {
    const lastKeyLine = allEntries[allEntries.length - 1];
    decisions.push(`Discussed ${topics.slice(0, 2).join(' and ')} (${lastKeyLine.speaker}).`);
  }

  if (actionItems.length === 0) {
    actionItems.push(`Follow up on ${topics[0].toLowerCase()} notes shared during the call.`);
  }

  const speakerCounts = new Map();
  for (const entry of allEntries) {
    speakerCounts.set(entry.speaker, (speakerCounts.get(entry.speaker) || 0) + 1);
  }

  const speakerHighlights = [...speakerCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, contributions]) => ({ name, contributions }));

  const overview = `"${title}" brought together ${uniqueSpeakers.length || 1} participant(s) for ${formatDurationHuman(
    durationSeconds
  )}. Key discussion centered around ${topics.slice(0, 3).join(', ')}, with ${decisions.length} noted outcome(s) and ${
    actionItems.length
  } follow-up item(s).`;

  return {
    overview,
    topics,
    decisions,
    actionItems,
    speakerHighlights,
    generatedAt: new Date().toISOString(),
    engine: 'MeetSphere Intelligence',
  };
}

export async function generateSummaryWithOptionalGemini(payload, apiKey) {
  if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) {
    return generateLocalSummary(payload);
  }

  const transcriptText = (payload.transcript || [])
    .map((t) => `[${t.speakerName}]: ${t.text}`)
    .join('\n');
  const chatText = (payload.chatMessages || [])
    .map((m) => `[Chat - ${m.senderName}]: ${m.text}`)
    .join('\n');

  if (!transcriptText && !chatText) {
    return generateLocalSummary(payload);
  }

  const prompt = `Summarize this video meeting titled "${payload.title}" cleanly in JSON with keys: overview (string), topics (string[]), decisions (string[]), actionItems (string[]). Keep it factual and concise.\n\nTranscript:\n${transcriptText}\n\nChat:\n${chatText}`;

  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    if (!resp.ok) {
      return generateLocalSummary(payload);
    }

    const json = await resp.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return generateLocalSummary(payload);
    const parsed = JSON.parse(rawText);
    return {
      overview: parsed.overview || generateLocalSummary(payload).overview,
      topics: Array.isArray(parsed.topics) ? parsed.topics : [],
      decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
      actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
      generatedAt: new Date().toISOString(),
      engine: 'Gemini AI + MeetSphere',
    };
  } catch {
    return generateLocalSummary(payload);
  }
}

export function extractAutoNote(text, speakerName) {
  const clean = (text || '').trim();
  if (clean.length < 18) return null;
  const isImportant =
    DECISION_PATTERNS.some((re) => re.test(clean)) ||
    ACTION_PATTERNS.some((re) => re.test(clean)) ||
    /\b(important|note|remember|key point|deadline|milestone|priority|blocked|issue|launch|release)\b/i.test(
      clean
    );
  if (!isImportant) return null;
  return {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    speakerName: speakerName || 'Participant',
    text: clean,
    pinned: DECISION_PATTERNS.some((re) => re.test(clean)),
    timestamp: new Date().toISOString(),
  };
}

const LOCAL_PHRASE_MAP = {
  es: {
    hello: 'hola',
    hi: 'hola',
    thanks: 'gracias',
    'thank you': 'gracias',
    'good morning': 'buenos días',
    meeting: 'reunión',
    agreed: 'de acuerdo',
    decided: 'decidido',
    yes: 'sí',
    no: 'no',
  },
  fr: {
    hello: 'bonjour',
    hi: 'salut',
    thanks: 'merci',
    'thank you': 'merci',
    'good morning': 'bonjour',
    meeting: 'réunion',
    agreed: 'd’accord',
    yes: 'oui',
    no: 'non',
  },
  de: {
    hello: 'hallo',
    thanks: 'danke',
    'thank you': 'danke',
    meeting: 'besprechung',
    agreed: 'einverstanden',
    yes: 'ja',
    no: 'nein',
  },
  hi: {
    hello: 'नमस्ते',
    hi: 'नमस्ते',
    thanks: 'धन्यवाद',
    'thank you': 'धन्यवाद',
    meeting: 'मीटिंग',
    yes: 'हाँ',
    no: 'नहीं',
  },
};

export async function translateText(text, targetLang = 'en', apiKey = '') {
  const clean = (text || '').trim();
  if (!clean || !targetLang || targetLang === 'en') {
    return { translatedText: clean, targetLang, engine: 'original' };
  }

  if (apiKey && apiKey.trim()) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          apiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Translate the following spoken caption naturally into language code "${targetLang}". Return ONLY the translated text without quotes:\n\n${clean}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (resp.ok) {
        const json = await resp.json();
        const out = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (out) return { translatedText: out, targetLang, engine: 'Gemini AI' };
      }
    } catch {
      // fall through
    }
  }

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(clean)}`;
    const resp = await fetch(url);
    if (resp.ok) {
      const data = await resp.json();
      const translated = Array.isArray(data?.[0])
        ? data[0].map((seg) => seg?.[0] || '').join('')
        : '';
      if (translated) {
        return { translatedText: translated, targetLang, engine: 'Live Translate' };
      }
    }
  } catch {
    // offline fallback
  }

  const dict = LOCAL_PHRASE_MAP[targetLang] || {};
  let fallback = clean;
  for (const [k, v] of Object.entries(dict)) {
    fallback = fallback.replace(new RegExp(`\\b${k}\\b`, 'gi'), v);
  }
  return {
    translatedText: fallback === clean ? `[${targetLang.toUpperCase()}] ${clean}` : fallback,
    targetLang,
    engine: 'Offline Fallback',
  };
}

export async function answerAssistantQuestion({
  question = '',
  title = 'MeetSphere Meeting',
  transcript = [],
  chatMessages = [],
  notes = [],
  attendance = [],
  polls = [],
  topics = [],
  durationSeconds = 0,
  apiKey = '',
}) {
  const q = question.trim();
  if (!q) {
    return { answer: 'Ask me anything about decisions, action items, notes, attendance, or topics.' };
  }

  if (apiKey && apiKey.trim()) {
    try {
      const context = [
        `Meeting: ${title} (Duration: ${formatDurationHuman(durationSeconds)})`,
        `Attendance: ${attendance.map((a) => `${a.name} (${a.status})`).join(', ') || 'N/A'}`,
        `Topics Tracked: ${topics.map((t) => `${t.title}: ${t.elapsedSeconds}s`).join(', ') || 'None'}`,
        `Auto Notes:\n${notes.map((n) => `- ${n.speakerName}: ${n.text}`).join('\n') || 'None'}`,
        `Transcript:\n${transcript.slice(-40).map((t) => `[${t.speakerName}]: ${t.text}`).join('\n') || 'None'}`,
        `Chat:\n${chatMessages.slice(-25).map((c) => `[${c.senderName}]: ${c.text}`).join('\n') || 'None'}`,
      ].join('\n\n');

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          apiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `You are MeetSphere AI Voice Assistant helping a participant privately during a meeting. Answer concisely based ONLY on the meeting context below.\n\n${context}\n\nQuestion: ${q}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (resp.ok) {
        const json = await resp.json();
        const ans = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (ans) return { answer: ans, engine: 'Gemini AI' };
      }
    } catch {
      // fall through
    }
  }

  const lower = q.toLowerCase();
  const summary = generateLocalSummary({
    title,
    transcript,
    chatMessages,
    participants: attendance.map((a) => a.name),
    durationSeconds,
  });

  if (/\b(who|attend|join|present|left|people|participant)\b/i.test(lower)) {
    const active = attendance.filter((a) => a.status === 'active').map((a) => a.name);
    const left = attendance.filter((a) => a.status !== 'active').map((a) => a.name);
    return {
      answer: `Currently in the room (${active.length}): ${active.join(', ') || 'None'}.${
        left.length ? ` Previously left: ${left.join(', ')}.` : ''
      }`,
      engine: 'MeetSphere AI',
    };
  }

  if (/\b(action|task|todo|follow up|assign|deadline)\b/i.test(lower)) {
    return {
      answer:
        summary.actionItems.length > 0
          ? `Action items identified so far:\n• ${summary.actionItems.join('\n• ')}`
          : 'No action items have been detected in captions or chat yet.',
      engine: 'MeetSphere AI',
    };
  }

  if (/\b(decid|decision|agree|conclusion|outcome)\b/i.test(lower)) {
    return {
      answer:
        summary.decisions.length > 0
          ? `Key decisions noted:\n• ${summary.decisions.join('\n• ')}`
          : 'No explicit decisions have been recorded yet.',
      engine: 'MeetSphere AI',
    };
  }

  if (/\b(time|topic|agenda|long|duration|spent)\b/i.test(lower)) {
    const topicStr =
      topics.length > 0
        ? ` Topic breakdown: ${topics.map((t) => `${t.title} (${formatDurationHuman(t.elapsedSeconds)})`).join(', ')}.`
        : '';
    return {
      answer: `The meeting has been running for ${formatDurationHuman(durationSeconds)}.${topicStr}`,
      engine: 'MeetSphere AI',
    };
  }

  if (/\b(poll|quiz|vote)\b/i.test(lower)) {
    return {
      answer:
        polls.length > 0
          ? `There ${polls.length === 1 ? 'is 1 poll' : `are ${polls.length} polls`}. Latest: "${
              polls[polls.length - 1].question
            }".`
          : 'No polls or quizzes have been created in this meeting yet.',
      engine: 'MeetSphere AI',
    };
  }

  if (/\b(miss|catch|summar|recap|note|happen|discuss)\b/i.test(lower)) {
    const notesPreview = notes.slice(-3).map((n) => `${n.speakerName}: ${n.text}`);
    return {
      answer: `${summary.overview}${
        notesPreview.length ? `\n\nRecent auto-notes:\n• ${notesPreview.join('\n• ')}` : ''
      }`,
      engine: 'MeetSphere AI',
    };
  }

  const keywords = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  const combinedLines = [
    ...transcript.map((t) => `${t.speakerName}: ${t.text}`),
    ...chatMessages.map((c) => `${c.senderName} (chat): ${c.text}`),
  ];
  const matching = combinedLines.filter((line) =>
    keywords.some((kw) => line.toLowerCase().includes(kw))
  );

  if (matching.length > 0) {
    return {
      answer: `Here is what was mentioned:\n• ${matching.slice(-3).join('\n• ')}`,
      engine: 'MeetSphere AI',
    };
  }

  return {
    answer: summary.overview,
    engine: 'MeetSphere AI',
  };
}
