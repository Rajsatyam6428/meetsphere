import React, { useState } from 'react';
import {
  X,
  Sparkles,
  Copy,
  Check,
  CheckCircle2,
  ListChecks,
  FileText,
  Mic,
  Send,
  Languages,
  Plus,
  CheckSquare,
  Square,
  CalendarClock,
} from 'lucide-react';
import {
  AISummary,
  ActionItem,
  AttendanceRecord,
  AutoNote,
  ChatMessage,
  MeetingTopic,
  Participant,
  TranscriptEntry,
} from '../../types/meetsphere';
import { apiUrl, safeJson } from '../../utils/storage';

export const TRANSLATION_LANGUAGES = [
  { code: 'en', label: 'English (Original)' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'ja', label: 'Japanese (日本語)' },
  { code: 'pt', label: 'Portuguese (Português)' },
  { code: 'ar', label: 'Arabic (العربية)' },
  { code: 'zh-CN', label: 'Chinese (中文)' },
];

interface AIHubPanelProps {
  title: string;
  serverBaseUrl?: string;
  apiKey?: string;
  durationSeconds: number;
  transcript: TranscriptEntry[];
  chatMessages: ChatMessage[];
  autoNotes: AutoNote[];
  actionItems: ActionItem[];
  attendance: AttendanceRecord[];
  topics: MeetingTopic[];
  participants: Participant[];
  summary: AISummary | null;
  generating: boolean;
  captionsOn: boolean;
  captionLanguage: string;
  onChangeCaptionLanguage: (lang: string) => void;
  onToggleCaptions: () => void;
  onGenerateSummary: () => void;
  onAddNote: (text: string) => void;
  onAddActionItem: (task: string, assignee: string, deadline: string) => void;
  onToggleActionItem: (itemId: string) => void;
  onClose: () => void;
}

export const AIHubPanel: React.FC<AIHubPanelProps> = ({
  title,
  serverBaseUrl,
  apiKey,
  durationSeconds,
  transcript,
  chatMessages,
  autoNotes,
  actionItems,
  attendance,
  topics,
  participants,
  summary,
  generating,
  captionsOn,
  captionLanguage,
  onChangeCaptionLanguage,
  onToggleCaptions,
  onGenerateSummary,
  onAddNote,
  onAddActionItem,
  onToggleActionItem,
  onClose,
}) => {
  const [tab, setTab] = useState<'summary' | 'assistant' | 'notes'>('summary');
  const [copied, setCopied] = useState(false);

  // AI Voice/Text Assistant state
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);
  const [qaHistory, setQaHistory] = useState<
    { id: string; q: string; a: string; engine?: string }[]
  >([]);

  // Notes & Action Items drafts
  const [noteDraft, setNoteDraft] = useState('');
  const [taskDraft, setTaskDraft] = useState('');
  const [taskAssignee, setTaskAssignee] = useState(participants[0]?.name || 'Team');
  const [taskDeadline, setTaskDeadline] = useState('');

  const copyMarkdown = async () => {
    const lines = [
      `# ${title} — AI Notes & Summary`,
      summary?.overview || '',
      '',
      '## Automatic Notes',
      ...autoNotes.map((n) => `- **${n.speakerName}**: ${n.text}`),
      '',
      '## Action Items',
      ...actionItems.map(
        (a) =>
          `- [${a.completed ? 'x' : ' '}] ${a.task} (${a.assignee}${
            a.deadline ? ` • Due ${a.deadline}` : ''
          })`
      ),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const askAssistant = async (qText: string) => {
    const q = qText.trim();
    if (!q) return;
    setAsking(true);
    setQuestion('');
    try {
      const resp = await fetch(apiUrl('/api/ai/assistant', serverBaseUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          title,
          transcript,
          chatMessages,
          notes: autoNotes,
          attendance,
          topics,
          durationSeconds,
          apiKey,
        }),
      });
      const data = await safeJson<{ answer?: string; engine?: string }>(resp);
      setQaHistory((prev) => [
        ...prev,
        {
          id: `qa-${Date.now()}`,
          q,
          a: data.answer || 'No answer generated.',
          engine: data.engine,
        },
      ]);
    } catch (err) {
      setQaHistory((prev) => [
        ...prev,
        {
          id: `qa-${Date.now()}`,
          q,
          a: err instanceof Error ? err.message : 'Unable to reach AI assistant.',
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const startVoiceQuestion = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    setListeningVoice(true);
    rec.onresult = (ev: any) => {
      const spoken = ev.results?.[0]?.[0]?.transcript;
      if (spoken) {
        void askAssistant(spoken);
      }
    };
    rec.onend = () => setListeningVoice(false);
    rec.onerror = () => setListeningVoice(false);
    try {
      rec.start();
    } catch {
      setListeningVoice(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
      <div className="px-5 py-3.5 border-b border-[#2D3743] flex items-center justify-between">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#15E8D8]" />
          MeetSphere AI
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={copyMarkdown}
            title="Copy notes & summary"
            className="p-1.5 rounded-full hover:bg-[#2D3743] text-[#8A96A3] hover:text-white"
          >
            {copied ? <Check className="w-4 h-4 text-[#15E8D8]" /> : <Copy className="w-4 h-4" />}
          </button>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1 p-2 border-b border-[#2D3743] bg-[#161B21] text-xs">
        <button
          type="button"
          onClick={() => setTab('summary')}
          className={`py-1.5 rounded-lg font-medium ${
            tab === 'summary' ? 'bg-[#15E8D8] text-[#0B1418] font-semibold' : 'text-[#8A96A3] hover:text-white'
          }`}
        >
          Summary
        </button>
        <button
          type="button"
          onClick={() => setTab('assistant')}
          className={`py-1.5 rounded-lg font-medium ${
            tab === 'assistant' ? 'bg-[#15E8D8] text-[#0B1418] font-semibold' : 'text-[#8A96A3] hover:text-white'
          }`}
        >
          AI Assistant
        </button>
        <button
          type="button"
          onClick={() => setTab('notes')}
          className={`py-1.5 rounded-lg font-medium ${
            tab === 'notes' ? 'bg-[#15E8D8] text-[#0B1418] font-semibold' : 'text-[#8A96A3] hover:text-white'
          }`}
        >
          Notes & Tasks
        </button>
      </div>

      {tab === 'summary' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGenerateSummary}
              disabled={generating}
              className="flex-1 py-2 px-3 rounded-lg bg-[#15E8D8] hover:bg-[#12CFC0] disabled:opacity-60 text-[#0B1418] font-semibold text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {generating ? 'Synthesizing...' : summary ? 'Refresh AI Summary' : 'Generate Summary'}
            </button>
            <button
              type="button"
              onClick={onToggleCaptions}
              className={`px-3 py-2 rounded-lg text-xs font-medium border ${
                captionsOn
                  ? 'bg-[#15E8D8]/20 border-[#15E8D8] text-[#15E8D8]'
                  : 'border-[#2D3743] text-[#E2E8F0] hover:bg-[#2D3743]'
              }`}
            >
              {captionsOn ? 'CC On' : 'CC Off'}
            </button>
          </div>

          {/* Live Translation Selector */}
          <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3 space-y-1.5">
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#8A96A3]">
              <Languages className="w-3.5 h-3.5 text-[#15E8D8]" />
              Live Caption Translation
            </label>
            <select
              value={captionLanguage}
              onChange={(e) => onChangeCaptionLanguage(e.target.value)}
              className="w-full rounded-lg bg-[#1E252C] border border-[#2D3743] px-2.5 py-1.5 text-xs text-[#E2E8F0] focus:outline-none"
            >
              {TRANSLATION_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          {summary && (
            <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3.5 space-y-3 text-xs">
              <span className="text-[11px] font-medium text-[#15E8D8]">{summary.engine}</span>
              <p className="text-[#E2E8F0] leading-relaxed">{summary.overview}</p>
              {summary.decisions.length > 0 && (
                <div>
                  <p className="flex items-center gap-1 text-[11px] font-semibold text-[#15E8D8] mb-1">
                    <CheckCircle2 className="w-3 h-3" /> Decisions
                  </p>
                  <ul className="space-y-1 text-[#E2E8F0]/90">
                    {summary.decisions.map((d, i) => (
                      <li key={i}>• {d}</li>
                    ))}
                  </ul>
                </div>
              )}
              {summary.actionItems.length > 0 && (
                <div>
                  <p className="flex items-center gap-1 text-[11px] font-semibold text-[#15E8D8] mb-1">
                    <ListChecks className="w-3 h-3" /> Suggested Action Items
                  </p>
                  <ul className="space-y-1.5 text-[#E2E8F0]/90">
                    {summary.actionItems.map((a, i) => (
                      <li key={i} className="flex items-start justify-between gap-2">
                        <span>• {a}</span>
                        <button
                          type="button"
                          onClick={() => onAddActionItem(a, participants[0]?.name || 'Team', '')}
                          className="shrink-0 px-1.5 py-0.5 rounded bg-[#15E8D8]/25 text-[#15E8D8] text-[10px] hover:bg-[#15E8D8] hover:text-[#0B1418]"
                        >
                          + Task
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#8A96A3]">
              <FileText className="w-3.5 h-3.5" /> Live Transcript ({transcript.length})
            </p>
            {transcript.length === 0 ? (
              <p className="text-xs text-[#8A96A3]">
                Turn on Captions (CC) to transcribe and translate speech in real time.
              </p>
            ) : (
              <div className="space-y-2">
                {transcript.map((t) => (
                  <div key={t.id} className="rounded-lg bg-[#161B21] px-3 py-2 text-xs space-y-1">
                    <div className="flex items-center justify-between text-[#8A96A3]">
                      <span className="font-medium text-[#E2E8F0]">{t.speakerName}</span>
                      <button
                        type="button"
                        onClick={() => onAddActionItem(t.text, t.speakerName, '')}
                        title="Convert to 1-click action item"
                        className="text-[10px] text-[#15E8D8] hover:underline"
                      >
                        + Action item
                      </button>
                    </div>
                    <p className="text-[#E2E8F0]/90">{t.text}</p>
                    {t.translatedText && t.translatedText !== t.text && (
                      <p className="text-[#15E8D8] italic">{t.translatedText}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'assistant' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3 text-xs text-[#8A96A3]">
              Ask private questions about this meeting without interrupting others.
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {[
                  'What did I miss?',
                  'List action items',
                  'Who is attending?',
                  'What was decided?',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void askAssistant(prompt)}
                    className="px-2.5 py-1 rounded-full bg-[#1E252C] border border-[#2D3743] text-[11px] text-[#E2E8F0] hover:border-[#15E8D8]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            {qaHistory.map((item) => (
              <div key={item.id} className="space-y-1.5 text-xs">
                <p className="font-medium text-[#15E8D8] text-right">{item.q}</p>
                <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3 whitespace-pre-line text-[#E2E8F0] leading-relaxed">
                  {item.a}
                </div>
              </div>
            ))}
            {asking && <p className="text-xs text-[#8A96A3] italic">Thinking...</p>}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askAssistant(question);
            }}
            className="p-3 border-t border-[#2D3743] flex items-center gap-2"
          >
            <button
              type="button"
              onClick={startVoiceQuestion}
              title="Ask with voice"
              className={`p-2 rounded-full ${
                listeningVoice
                  ? 'bg-[#FF5A5F] text-white animate-pulse'
                  : 'bg-[#2D3743] text-[#E2E8F0] hover:bg-[#4A4E52]'
              }`}
            >
              <Mic className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask AI privately..."
              className="flex-1 rounded-full bg-[#161B21] border border-[#2D3743] px-3.5 py-2 text-xs text-[#E2E8F0] focus:border-[#15E8D8] focus:outline-none"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="p-2 rounded-full bg-[#15E8D8] text-[#0B1418] font-semibold disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {tab === 'notes' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Automatic Notes */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#8A96A3] uppercase tracking-wide">
              Automatic Notes ({autoNotes.length})
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (noteDraft.trim()) {
                  onAddNote(noteDraft.trim());
                  setNoteDraft('');
                }
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Add a pinned note..."
                className="flex-1 rounded-lg bg-[#161B21] border border-[#2D3743] px-3 py-1.5 text-xs focus:outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-lg bg-[#2D3743] text-xs hover:bg-[#4A4E52]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
            {autoNotes.length === 0 ? (
              <p className="text-xs text-[#8A96A3]">
                Key points from captions & chat appear here automatically.
              </p>
            ) : (
              <div className="space-y-1.5">
                {autoNotes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg bg-[#161B21] border border-[#2D3743] px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#15E8D8]">{n.speakerName}: </span>
                    <span className="text-[#E2E8F0]">{n.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* One-Click Action Items */}
          <div className="pt-4 border-t border-[#2D3743] space-y-2.5">
            <p className="text-xs font-semibold text-[#8A96A3] uppercase tracking-wide">
              One-Click Action Items ({actionItems.length})
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (taskDraft.trim()) {
                  onAddActionItem(taskDraft.trim(), taskAssignee, taskDeadline);
                  setTaskDraft('');
                  setTaskDeadline('');
                }
              }}
              className="rounded-xl bg-[#161B21] border border-[#2D3743] p-2.5 space-y-2"
            >
              <input
                type="text"
                value={taskDraft}
                onChange={(e) => setTaskDraft(e.target.value)}
                placeholder="Task description..."
                className="w-full bg-transparent text-xs text-[#E2E8F0] focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <select
                  value={taskAssignee}
                  onChange={(e) => setTaskAssignee(e.target.value)}
                  className="flex-1 rounded bg-[#1E252C] border border-[#2D3743] px-2 py-1 text-[11px]"
                >
                  <option value="Team">Team</option>
                  {participants.map((p) => (
                    <option key={p.socketId} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={taskDeadline}
                  onChange={(e) => setTaskDeadline(e.target.value)}
                  className="rounded bg-[#1E252C] border border-[#2D3743] px-2 py-1 text-[11px]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-[#15E8D8] text-[#0B1418] font-semibold text-[11px] font-medium"
                >
                  Add
                </button>
              </div>
            </form>

            <div className="space-y-1.5">
              {actionItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleActionItem(item.id)}
                  className="w-full flex items-start gap-2.5 rounded-lg bg-[#161B21] px-3 py-2 text-left text-xs hover:bg-[#303134]"
                >
                  {item.completed ? (
                    <CheckSquare className="w-4 h-4 text-[#15E8D8] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-[#8A96A3] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className={item.completed ? 'line-through text-[#8A96A3]' : 'text-[#E2E8F0]'}>
                      {item.task}
                    </p>
                    <p className="text-[10px] text-[#8A96A3] mt-0.5 inline-flex items-center gap-2">
                      <span>Owner: {item.assignee}</span>
                      {item.deadline && (
                        <span className="inline-flex items-center gap-0.5 text-[#15E8D8]">
                          <CalendarClock className="w-3 h-3" /> {item.deadline}
                        </span>
                      )}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
