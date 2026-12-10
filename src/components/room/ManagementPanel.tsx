import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Sparkles,
  PenTool,
  Grid2X2,
  BarChart3,
  Clock,
  Gamepad2,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Lock,
  Shield,
} from 'lucide-react';
import { ActionItem, Poll } from '../../types/meetsphere';

interface ManagementPanelProps {
  userId: string;
  isHost: boolean;
  participantCount: number;
  allowMic: boolean;
  polls: Poll[];
  actionItems: ActionItem[];
  defaultAssignee: string;
  onCamControlAll: (videoOff: boolean) => void;
  onMuteAll: () => void;
  onAllowMicAll: () => void;
  onUnmuteAll: () => void;
  onVotePoll: (pollId: string, optionId: string) => void;
  onCreatePoll: (
    question: string,
    kind: 'poll' | 'quiz',
    options: { text: string; isCorrect?: boolean }[]
  ) => void;
  onToggleActionItem: (itemId: string) => void;
  onAddActionItem: (task: string, assignee: string, deadline: string) => void;
  onOpenTool: (tool: 'ai-summary' | 'breakout' | 'polls' | 'focus' | 'games' | 'whiteboard') => void;
}

export const ManagementPanel: React.FC<ManagementPanelProps> = ({
  userId,
  isHost,
  participantCount,
  allowMic,
  polls,
  actionItems,
  defaultAssignee,
  onCamControlAll,
  onMuteAll,
  onAllowMicAll,
  onUnmuteAll,
  onVotePoll,
  onCreatePoll,
  onToggleActionItem,
  onAddActionItem,
  onOpenTool,
}) => {
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpts, setPollOpts] = useState(['', '', '']);

  const [addingTodo, setAddingTodo] = useState(false);
  const [todoDraft, setTodoDraft] = useState('');
  const [checklistExpanded, setChecklistExpanded] = useState(false);

  const activePoll = polls[polls.length - 1] || null;
  const totalVotes = activePoll
    ? activePoll.options.reduce((sum, opt) => sum + opt.votes.length, 0)
    : 0;

  const submitQuickPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pollOpts
      .map((t) => ({ text: t.trim() }))
      .filter((o) => o.text.length > 0);
    if (!pollQuestion.trim() || cleaned.length < 2) return;
    onCreatePoll(pollQuestion.trim(), 'poll', cleaned);
    setPollQuestion('');
    setPollOpts(['', '', '']);
    setCreatingPoll(false);
  };

  const submitTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!todoDraft.trim()) return;
    onAddActionItem(todoDraft.trim(), defaultAssignee, 'This week');
    setTodoDraft('');
    setAddingTodo(false);
  };

  return (
    <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6 text-sm">
      {isHost && participantCount > 1 && (
        <section className="rounded-xl border border-[#2D3743] bg-[#161B21] p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#15E8D8]">
            <Shield className="w-3.5 h-3.5" />
            Admin Controls
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onCamControlAll(false)}
              className="py-2 px-2.5 rounded-lg bg-[#15E8D8] text-[#0B1418] text-xs font-semibold hover:bg-[#12CFC0] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" />
              All Cams On
            </button>
            <button
              type="button"
              onClick={() => onCamControlAll(true)}
              className="py-2 px-2.5 rounded-lg border border-[#2D3743] bg-[#1E252C] text-white text-xs font-medium hover:bg-[#252E37] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <VideoOff className="w-3.5 h-3.5" />
              All Cams Off
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={onMuteAll}
              className={`py-2 px-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                !allowMic
                  ? 'border-[#FF5A5F]/60 bg-[#FF5A5F]/15 text-[#FF8A8E]'
                  : 'border-[#2D3743] bg-[#1E252C] text-[#E2E8F0] hover:bg-[#252E37]'
              }`}
            >
              <MicOff className="w-3.5 h-3.5 shrink-0" />
              Mute All
            </button>
            <button
              type="button"
              onClick={onAllowMicAll}
              className={`py-2 px-1.5 rounded-lg text-[11px] inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                !allowMic
                  ? 'border border-[#15E8D8]/60 bg-[#15E8D8]/15 text-[#15E8D8] font-semibold hover:bg-[#15E8D8]/25'
                  : 'border border-[#2D3743] bg-[#1E252C] text-[#E2E8F0] font-medium hover:bg-[#252E37]'
              }`}
            >
              <Mic className="w-3.5 h-3.5 shrink-0" />
              Allow
            </button>
            <button
              type="button"
              onClick={onUnmuteAll}
              className="py-2 px-1.5 rounded-lg bg-[#15E8D8] text-[#0B1418] text-[11px] font-semibold hover:bg-[#12CFC0] inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 shrink-0" />
              Unmute All
            </button>
          </div>
          {!allowMic && (
            <p className="flex items-center gap-1.5 text-[11px] text-[#FF8A8E]">
              <Lock className="w-3 h-3 shrink-0" />
              Mics locked — others cannot unmute until you allow or unmute them.
            </p>
          )}
        </section>
      )}

      {/* Live Poll Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Poll</h3>
          <button
            type="button"
            onClick={() => setCreatingPoll((v) => !v)}
            className="text-xs font-medium text-[#15E8D8] hover:underline"
          >
            {creatingPoll ? 'Cancel' : '+ New poll'}
          </button>
        </div>

        {creatingPoll ? (
          <form
            onSubmit={submitQuickPoll}
            className="rounded-xl border border-[#2D3743] bg-[#161B21] p-3 space-y-2.5 animate-popover-up"
          >
            <input
              type="text"
              required
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Ask a question..."
              className="w-full rounded-lg border border-[#2D3743] bg-[#1E252C] px-3 py-2 text-xs text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
            />
            {pollOpts.map((opt, idx) => (
              <input
                key={idx}
                type="text"
                value={opt}
                onChange={(e) => {
                  const next = [...pollOpts];
                  next[idx] = e.target.value;
                  setPollOpts(next);
                }}
                placeholder={`Option ${idx + 1}${idx < 2 ? ' *' : ' (optional)'}`}
                className="w-full rounded-lg border border-[#2D3743] bg-[#1E252C] px-3 py-1.5 text-xs text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
              />
            ))}
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-[#15E8D8] text-[#0B1418] text-xs font-semibold hover:bg-[#12CFC0]"
            >
              Launch poll
            </button>
          </form>
        ) : activePoll ? (
          <div className="space-y-2.5">
            <p className="text-[13px] font-medium text-[#15E8D8] leading-snug">
              {activePoll.question}
            </p>
            <div className="space-y-2">
              {activePoll.options.map((opt) => {
                const voted = opt.votes.includes(userId);
                const pct = totalVotes > 0 ? Math.round((opt.votes.length / totalVotes) * 100) : 0;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={activePoll.closed}
                    onClick={() => onVotePoll(activePoll.id, opt.id)}
                    className={`relative w-full overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                      voted
                        ? 'border-[#15E8D8]'
                        : 'border-[#2D3743] hover:border-[#15E8D8]/60'
                    } bg-[#161B21]`}
                  >
                    <div
                      className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                        voted ? 'bg-[#15E8D8]/30' : 'bg-[#15E8D8]/12'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative px-3 py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${
                            voted
                              ? 'bg-[#15E8D8] border-[#15E8D8] text-[#0B1418]'
                              : 'border-[#8A96A3]'
                          }`}
                        >
                          {voted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                        <span className="text-xs font-medium text-white truncate">{opt.text}</span>
                      </div>
                      <span className="text-xs font-semibold text-[#8A96A3] shrink-0">
                        {opt.votes.length}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#8A96A3]">{totalVotes} votes total</p>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#2D3743] bg-[#161B21]/60 p-3.5 space-y-2">
            <p className="text-xs text-[#8A96A3]">
              Ask everyone a quick question or gather feedback during the call.
            </p>
            <button
              type="button"
              onClick={() => setCreatingPoll(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#15E8D8]/15 text-[#15E8D8] text-xs font-semibold hover:bg-[#15E8D8]/25"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Create quick poll
            </button>
          </div>
        )}
      </section>

      {/* To Do / Action Items Section */}
      <section className="space-y-3 pt-1 border-t border-[#262F3A]">
        <div className="flex items-center justify-between pt-2">
          <h3 className="text-sm font-semibold text-white">To Do</h3>
          <span className="text-[11px] text-[#8A96A3]">
            {actionItems.filter((a) => a.completed).length}/{actionItems.length}
          </span>
        </div>

        <div className="space-y-2.5">
          {actionItems.length === 0 && !addingTodo && (
            <p className="text-xs text-[#8A96A3]">
              No tasks yet. Tap <strong className="text-[#15E8D8]">+</strong> below to capture an
              action item.
            </p>
          )}
          {actionItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggleActionItem(item.id)}
              className="w-full flex items-start gap-2.5 text-left group"
            >
              <span
                className={`mt-0.5 w-4 h-4 rounded-[5px] flex items-center justify-center shrink-0 border transition-colors ${
                  item.completed
                    ? 'bg-[#8A96A3]/30 border-[#8A96A3]/60 text-white'
                    : 'border-[#8A96A3] group-hover:border-[#15E8D8]'
                }`}
              >
                {item.completed && <Check className="w-3 h-3 stroke-[2.5]" />}
              </span>
              <span
                className={`text-xs leading-relaxed ${
                  item.completed ? 'text-[#6E7A87] line-through' : 'text-[#E2E8F0]'
                }`}
              >
                {item.task}
              </span>
            </button>
          ))}
        </div>

        {addingTodo ? (
          <form onSubmit={submitTodo} className="flex items-center gap-2 pt-1 animate-popover-up">
            <input
              type="text"
              autoFocus
              value={todoDraft}
              onChange={(e) => setTodoDraft(e.target.value)}
              placeholder="Add action item..."
              className="flex-1 rounded-lg border border-[#2D3743] bg-[#161B21] px-3 py-1.5 text-xs text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg bg-[#15E8D8] text-[#0B1418] text-xs font-semibold"
            >
              Add
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAddingTodo(true)}
            aria-label="Add To Do item"
            title="Add To Do item"
            className="w-6 h-6 rounded-md bg-[#15E8D8] text-[#0B1418] hover:bg-[#12CFC0] flex items-center justify-center active:scale-95 transition-all"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        )}
      </section>

      {/* Collapsible Checklist / Quick Tools Drawer Link */}
      <section className="pt-2 border-t border-[#262F3A]">
        <button
          type="button"
          onClick={() => setChecklistExpanded((v) => !v)}
          className="flex items-center justify-between w-full py-1 text-sm font-semibold text-white hover:text-[#15E8D8] transition-colors"
        >
          <span>Checklist &amp; Tools</span>
          {checklistExpanded ? (
            <ChevronUp className="w-4 h-4 text-[#8A96A3]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#8A96A3]" />
          )}
        </button>

        {checklistExpanded && (
          <div className="mt-2.5 grid grid-cols-2 gap-2 animate-popover-up">
            <button
              type="button"
              onClick={() => onOpenTool('ai-summary')}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-xs text-white"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#15E8D8]" />
              AI Summary
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('whiteboard')}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-xs text-white"
            >
              <PenTool className="w-3.5 h-3.5 text-[#15E8D8]" />
              Whiteboard
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('breakout')}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-xs text-white"
            >
              <Grid2X2 className="w-3.5 h-3.5 text-[#15E8D8]" />
              Breakout
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('focus')}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-xs text-white"
            >
              <Clock className="w-3.5 h-3.5 text-[#15E8D8]" />
              Time &amp; Music
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('games')}
              className="col-span-2 flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-xs text-white"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-[#15E8D8]" />
              Break Games &amp; Polls
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
