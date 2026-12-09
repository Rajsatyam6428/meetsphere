import React, { useEffect, useState } from 'react';
import {
  X,
  BarChart3,
  Plus,
  Check,
  Gamepad2,
  Clock,
  Play,
  Pause,
  Music,
  Smile,
  UserCheck,
  Download,
  Bell,
  HandMetal,
} from 'lucide-react';
import {
  AmbientMusicPreset,
  AttendanceRecord,
  GameState,
  MeetingTopic,
  MoodEntry,
  Participant,
  Poll,
} from '../../types/meetsphere';
import { formatDuration } from '../../utils/storage';

const TRIVIA_QUESTIONS = [
  {
    q: 'Which protocol powers peer-to-peer real-time video & audio in browsers?',
    options: ['WebRTC', 'FTP', 'SMTP', 'GraphQL'],
    correct: 0,
  },
  {
    q: 'What does TLS stand for in secure online meetings?',
    options: [
      'Transport Layer Security',
      'Terminal Link System',
      'Time Latency Standard',
      'Total Line Sync',
    ],
    correct: 0,
  },
  {
    q: 'Which file format does Calendar integration export for invites?',
    options: ['.ics', '.csv', '.png', '.wav'],
    correct: 0,
  },
  {
    q: 'What audio technique prevents background fan hum during calls?',
    options: ['Noise suppression', 'Color grading', 'Screen mirroring', 'Aspect cropping'],
    correct: 0,
  },
  {
    q: 'Which gesture lets you ask a question politely without interrupting?',
    options: ['Raise hand', 'Mute all', 'Lock room', 'Record call'],
    correct: 0,
  },
  {
    q: 'Which MeetSphere color represents primary actions?',
    options: ['#15E8D8 Blue', '#FF00FF Neon Pink', '#000000 Pure Black', '#FFFF00 Yellow'],
    correct: 0,
  },
];

/* ---------------- Polls & Quizzes Panel ---------------- */
export const PollsPanel: React.FC<{
  userId: string;
  polls: Poll[];
  onCreatePoll: (
    question: string,
    kind: 'poll' | 'quiz',
    options: { text: string; isCorrect?: boolean }[]
  ) => void;
  onVote: (pollId: string, optionId: string) => void;
  onClosePoll: (pollId: string) => void;
  onClose: () => void;
}> = ({ userId, polls, onCreatePoll, onVote, onClosePoll, onClose }) => {
  const [creating, setCreating] = useState(false);
  const [kind, setKind] = useState<'poll' | 'quiz'>('poll');
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [correctIdx, setCorrectIdx] = useState(0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const valid = options
      .map((t, i) => ({ text: t.trim(), isCorrect: kind === 'quiz' && i === correctIdx }))
      .filter((o) => o.text.length > 0);
    if (!question.trim() || valid.length < 2) return;
    onCreatePoll(question.trim(), kind, valid);
    setQuestion('');
    setOptions(['', '']);
    setCreating(false);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
      <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#15E8D8]" />
          Polls & Quizzes
        </h2>
        <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!creating ? (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="w-full py-2 rounded-lg bg-[#15E8D8] hover:bg-[#12CFC0] text-[#0B1418] font-semibold text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Create poll or quiz
          </button>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3.5 space-y-3 text-xs"
          >
            <div className="grid grid-cols-2 gap-1.5">
              {(['poll', 'quiz'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={`py-1.5 rounded-lg capitalize font-medium ${
                    kind === k ? 'bg-[#15E8D8] text-[#0B1418] font-semibold' : 'bg-[#1E252C] text-[#8A96A3]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={kind === 'quiz' ? 'Quiz question...' : 'Ask a poll question...'}
              className="w-full rounded-lg bg-[#1E252C] border border-[#2D3743] px-3 py-2 text-xs focus:outline-none"
            />
            <div className="space-y-1.5">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  {kind === 'quiz' && (
                    <input
                      type="radio"
                      name="correctOpt"
                      checked={correctIdx === idx}
                      onChange={() => setCorrectIdx(idx)}
                      title="Mark correct answer"
                      className="accent-[#15E8D8]"
                    />
                  )}
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) =>
                      setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    placeholder={`Option ${idx + 1}`}
                    className="flex-1 rounded-lg bg-[#1E252C] border border-[#2D3743] px-2.5 py-1.5 text-xs focus:outline-none"
                  />
                </div>
              ))}
              {options.length < 5 && (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => [...prev, ''])}
                  className="text-[11px] text-[#15E8D8] hover:underline"
                >
                  + Add option
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="flex-1 py-1.5 rounded-lg border border-[#2D3743]"
              >
                Cancel
              </button>
              <button type="submit" className="flex-1 py-1.5 rounded-lg bg-[#15E8D8] text-[#0B1418] font-semibold">
                Launch
              </button>
            </div>
          </form>
        )}

        {polls.length === 0 ? (
          <p className="text-center text-xs text-[#8A96A3] py-6">
            No active polls or quizzes yet.
          </p>
        ) : (
          polls.map((poll) => {
            const totalVotes = poll.options.reduce((s, o) => s + o.votes.length, 0);
            return (
              <div
                key={poll.id}
                className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3.5 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-wide text-[#15E8D8] font-semibold">
                      {poll.kind === 'quiz' ? 'Quiz' : 'Poll'} • {poll.createdBy}
                    </span>
                    <p className="text-sm font-medium text-[#E2E8F0] mt-0.5">{poll.question}</p>
                  </div>
                  {!poll.closed && (
                    <button
                      type="button"
                      onClick={() => onClosePoll(poll.id)}
                      className="text-[11px] text-[#8A96A3] hover:text-white shrink-0"
                    >
                      End
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  {poll.options.map((opt) => {
                    const voted = opt.votes.includes(userId);
                    const pct = totalVotes > 0 ? Math.round((opt.votes.length / totalVotes) * 100) : 0;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={poll.closed}
                        onClick={() => onVote(poll.id, opt.id)}
                        className={`relative w-full text-left rounded-lg border px-3 py-2 overflow-hidden transition-colors ${
                          voted
                            ? 'border-[#15E8D8] bg-[#15E8D8]/15'
                            : 'border-[#2D3743] hover:border-[#5F6368]'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-[#15E8D8]/20 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5">
                            {voted && <Check className="w-3.5 h-3.5 text-[#15E8D8]" />}
                            {opt.text}
                            {poll.closed && poll.kind === 'quiz' && opt.isCorrect && (
                              <span className="text-[10px] text-[#15E8D8] font-semibold">
                                (Correct)
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] text-[#8A96A3]">
                            {opt.votes.length} ({pct}%)
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

/* ---------------- Virtual Meeting Games Panel ---------------- */
export const GamesPanel: React.FC<{
  userId: string;
  gameState: GameState;
  onGameAction: (action: any) => void;
  onClose: () => void;
}> = ({ userId, gameState, onGameAction, onClose }) => {
  const triviaQ =
    gameState?.type === 'trivia'
      ? TRIVIA_QUESTIONS[gameState.questionIndex % TRIVIA_QUESTIONS.length]
      : null;
  const userChoice =
    gameState?.type === 'trivia'
      ? gameState.answeredBy?.[String(gameState.questionIndex)]?.[userId]
      : undefined;

  return (
    <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
      <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Gamepad2 className="w-4 h-4 text-[#15E8D8]" />
          Break Games
        </h2>
        <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onGameAction({ type: 'start-tictactoe' })}
            className="py-2 px-3 rounded-lg bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-xs font-medium"
          >
            New Tic-Tac-Toe
          </button>
          <button
            type="button"
            onClick={() => onGameAction({ type: 'start-trivia' })}
            className="py-2 px-3 rounded-lg bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-xs font-medium"
          >
            Team Trivia
          </button>
        </div>

        {!gameState && (
          <p className="text-xs text-[#8A96A3] text-center py-8">
            Start a multiplayer break game synced live with everyone in the room.
          </p>
        )}

        {gameState?.type === 'tictactoe' && (
          <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span>
                {gameState.winner
                  ? gameState.winner === 'DRAW'
                    ? 'Draw!'
                    : `Winner: ${gameState.winner}`
                  : `Turn: ${gameState.turn}`}
              </span>
              <span className="text-[#8A96A3]">
                X: {gameState.playerX} {gameState.playerO ? `• O: ${gameState.playerO}` : ''}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 max-w-[220px] mx-auto">
              {gameState.board.map((cell, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onGameAction({ type: 'move-tictactoe', index: idx })}
                  className="aspect-square rounded-lg bg-[#1E252C] border border-[#2D3743] hover:border-[#15E8D8] text-xl font-bold flex items-center justify-center"
                >
                  <span className={cell === 'X' ? 'text-[#15E8D8]' : 'text-[#15E8D8]'}>{cell}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {gameState?.type === 'trivia' && triviaQ && (
          <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between text-[#8A96A3]">
              <span>
                Question {(gameState.questionIndex % TRIVIA_QUESTIONS.length) + 1} /{' '}
                {TRIVIA_QUESTIONS.length}
              </span>
              <button
                type="button"
                onClick={() => onGameAction({ type: 'next-trivia' })}
                className="text-[#15E8D8] hover:underline font-medium"
              >
                Next question →
              </button>
            </div>
            <p className="text-sm font-medium text-[#E2E8F0]">{triviaQ.q}</p>
            <div className="space-y-1.5">
              {triviaQ.options.map((opt, idx) => {
                const picked = userChoice === idx;
                const showResult = userChoice !== undefined;
                const isRight = idx === triviaQ.correct;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={showResult}
                    onClick={() =>
                      onGameAction({
                        type: 'answer-trivia',
                        choiceIndex: idx,
                        isCorrect: isRight,
                      })
                    }
                    className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                      showResult && isRight
                        ? 'border-[#15E8D8] bg-[#15E8D8]/20 text-[#15E8D8]'
                        : picked
                          ? 'border-[#FF5A5F] bg-[#FF5A5F]/20 text-[#FF8A8E]'
                          : 'border-[#2D3743] hover:border-[#15E8D8]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {Object.keys(gameState.scores || {}).length > 0 && (
              <div className="pt-2 border-t border-[#2D3743] flex flex-wrap gap-2">
                {Object.entries(gameState.scores).map(([player, score]) => (
                  <span key={player} className="px-2 py-0.5 rounded bg-[#1E252C] text-[11px]">
                    {player}: {score}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- Topic Time Tracker, Music, Mood, Break & Sign Language Panel ---------------- */
export const FocusAndWellnessPanel: React.FC<{
  topics: MeetingTopic[];
  onAddTopic: (title: string) => void;
  onToggleTopic: (topicId: string) => void;
  musicPreset: AmbientMusicPreset;
  musicVolume: number;
  onChangeMusic: (preset: AmbientMusicPreset, volume: number) => void;
  breakMinutes: number;
  onChangeBreakMinutes: (mins: number) => void;
  moodConsent: boolean;
  myMood: MoodEntry['mood'];
  moodSummary: MoodEntry[];
  onUpdateMood: (consented: boolean, mood: MoodEntry['mood']) => void;
  signLanguageMode: boolean;
  onToggleSignLanguage: () => void;
  participants: Participant[];
  interpreterSocketId: string | null;
  onSetInterpreter: (socketId: string | null) => void;
  onClose: () => void;
}> = ({
  topics,
  onAddTopic,
  onToggleTopic,
  musicPreset,
  musicVolume,
  onChangeMusic,
  breakMinutes,
  onChangeBreakMinutes,
  moodConsent,
  myMood,
  moodSummary,
  onUpdateMood,
  signLanguageMode,
  onToggleSignLanguage,
  participants,
  interpreterSocketId,
  onSetInterpreter,
  onClose,
}) => {
  const [topicDraft, setTopicDraft] = useState('');
  const [nowTick, setNowTick] = useState(Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const getTopicElapsed = (topic: MeetingTopic) =>
    topic.elapsedSeconds +
    (topic.activeSince ? Math.max(0, Math.floor((nowTick - topic.activeSince) / 1000)) : 0);

  return (
    <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
      <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
        <h2 className="text-base font-semibold">Focus, Wellness & Accessibility</h2>
        <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        {/* Meeting Topic Time Tracker */}
        <section className="space-y-2.5">
          <p className="flex items-center gap-1.5 font-semibold text-[#8A96A3] uppercase tracking-wide">
            <Clock className="w-3.5 h-3.5 text-[#15E8D8]" /> Topic Time Tracker
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (topicDraft.trim()) {
                onAddTopic(topicDraft.trim());
                setTopicDraft('');
              }
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={topicDraft}
              onChange={(e) => setTopicDraft(e.target.value)}
              placeholder="Add agenda topic..."
              className="flex-1 rounded-lg bg-[#161B21] border border-[#2D3743] px-3 py-1.5 text-xs focus:outline-none"
            />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#15E8D8] text-[#0B1418] font-semibold">
              Add
            </button>
          </form>
          <div className="space-y-1.5">
            {topics.map((t) => {
              const running = Boolean(t.activeSince);
              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-lg bg-[#161B21] border border-[#2D3743] px-3 py-2"
                >
                  <span className="truncate font-medium">{t.title}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[#15E8D8]">
                      {formatDuration(getTopicElapsed(t))}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleTopic(t.id)}
                      className="p-1 rounded bg-[#2D3743] hover:bg-[#4A4E52]"
                    >
                      {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Smart Background Music */}
        <section className="pt-3 border-t border-[#2D3743] space-y-2.5">
          <p className="flex items-center gap-1.5 font-semibold text-[#8A96A3] uppercase tracking-wide">
            <Music className="w-3.5 h-3.5 text-[#15E8D8]" /> Smart Background Music
          </p>
          <select
            value={musicPreset}
            onChange={(e) =>
              onChangeMusic(e.target.value as AmbientMusicPreset, musicVolume)
            }
            className="w-full rounded-lg bg-[#161B21] border border-[#2D3743] px-3 py-2 text-xs"
          >
            <option value="off">Off</option>
            <option value="lofi-pad">Lo-Fi Warm Pad (auto-ducks on speech)</option>
            <option value="soft-rain">Soft Focus Rain</option>
            <option value="calm-chimes">Calm Ambient Chimes</option>
          </select>
          {musicPreset !== 'off' && (
            <input
              type="range"
              min={0.02}
              max={0.25}
              step={0.01}
              value={musicVolume}
              onChange={(e) => onChangeMusic(musicPreset, Number(e.target.value))}
              className="w-full accent-[#15E8D8]"
            />
          )}
        </section>

        {/* Meeting Break Reminder */}
        <section className="pt-3 border-t border-[#2D3743] space-y-2">
          <p className="flex items-center gap-1.5 font-semibold text-[#8A96A3] uppercase tracking-wide">
            <Bell className="w-3.5 h-3.5 text-[#15E8D8]" /> Break Reminder
          </p>
          <select
            value={breakMinutes}
            onChange={(e) => onChangeBreakMinutes(Number(e.target.value))}
            className="w-full rounded-lg bg-[#161B21] border border-[#2D3743] px-3 py-2 text-xs"
          >
            <option value={0}>Off</option>
            <option value={1}>Every 1 min (Quick preview)</option>
            <option value={25}>Every 25 minutes</option>
            <option value={45}>Every 45 minutes</option>
            <option value={60}>Every 60 minutes</option>
          </select>
        </section>

        {/* Consent-Based Live Mood Detection */}
        <section className="pt-3 border-t border-[#2D3743] space-y-2.5">
          <p className="flex items-center gap-1.5 font-semibold text-[#8A96A3] uppercase tracking-wide">
            <Smile className="w-3.5 h-3.5 text-[#15E8D8]" /> Live Mood & Engagement
          </p>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Consent to share my mood pulse</span>
            <input
              type="checkbox"
              checked={moodConsent}
              onChange={(e) => onUpdateMood(e.target.checked, myMood)}
              className="accent-[#15E8D8]"
            />
          </label>
          {moodConsent && (
            <div className="flex flex-wrap gap-1.5">
              {(['Focused', 'Engaged', 'Happy', 'Curious', 'Tired'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateMood(true, m)}
                  className={`px-2.5 py-1 rounded-full text-[11px] border ${
                    myMood === m
                      ? 'bg-[#15E8D8] border-[#15E8D8] text-[#0B1418] font-semibold'
                      : 'border-[#2D3743] text-[#8A96A3]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
          {moodSummary.length > 0 && (
            <div className="rounded-lg bg-[#161B21] p-2.5 space-y-1">
              <p className="text-[11px] text-[#8A96A3]">
                Consented participants ({moodSummary.length}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {moodSummary.map((entry) => (
                  <span
                    key={entry.socketId}
                    className="px-2 py-0.5 rounded bg-[#1E252C] text-[11px]"
                  >
                    {entry.name.split(' ')[0]}: {entry.mood} ({entry.engagement}%)
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Sign Language Support */}
        <section className="pt-3 border-t border-[#2D3743] space-y-2.5">
          <p className="flex items-center gap-1.5 font-semibold text-[#8A96A3] uppercase tracking-wide">
            <HandMetal className="w-3.5 h-3.5 text-[#15E8D8]" /> Sign Language Support
          </p>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Enable Sign Language quick-phrase & visual card</span>
            <input
              type="checkbox"
              checked={signLanguageMode}
              onChange={onToggleSignLanguage}
              className="accent-[#15E8D8]"
            />
          </label>
          <div>
            <label className="block text-[11px] text-[#8A96A3] mb-1">
              Pin Sign Language Interpreter
            </label>
            <select
              value={interpreterSocketId || ''}
              onChange={(e) => onSetInterpreter(e.target.value || null)}
              className="w-full rounded-lg bg-[#161B21] border border-[#2D3743] px-3 py-2 text-xs"
            >
              <option value="">None</option>
              {participants.map((p) => (
                <option key={p.socketId} value={p.socketId}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </section>
      </div>
    </div>
  );
};

/* ---------------- Smart Attendance Panel ---------------- */
export const AttendancePanel: React.FC<{
  attendance: AttendanceRecord[];
  onClose: () => void;
}> = ({ attendance, onClose }) => {
  const exportCsv = () => {
    const rows = [
      ['Name', 'Role', 'Status', 'First Joined', 'Left At', 'Rejoins'],
      ...attendance.map((a) => [
        a.name,
        a.role,
        a.status,
        a.firstJoinedAt,
        a.leftAt || 'Still in call',
        String(a.rejoinCount),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meetsphere-attendance-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
      <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-[#15E8D8]" />
          Smart Attendance ({attendance.length})
        </h2>
        <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-3 flex-1 overflow-y-auto text-xs">
        <button
          type="button"
          onClick={exportCsv}
          className="w-full py-2 rounded-lg border border-[#2D3743] hover:bg-[#2D3743] inline-flex items-center justify-center gap-1.5 font-medium"
        >
          <Download className="w-3.5 h-3.5" /> Export Attendance CSV
        </button>

        <div className="space-y-2">
          {attendance.map((a) => (
            <div
              key={a.userId}
              className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3 flex items-center justify-between gap-2"
            >
              <div>
                <p className="font-medium text-[#E2E8F0]">{a.name}</p>
                <p className="text-[11px] text-[#8A96A3] mt-0.5">
                  {a.role} • Joined{' '}
                  {new Date(a.firstJoinedAt).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                  a.status === 'active'
                    ? 'bg-[#15E8D8]/25 text-[#15E8D8]'
                    : 'bg-[#2D3743] text-[#8A96A3]'
                }`}
              >
                {a.status === 'active' ? 'Present' : 'Left'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
