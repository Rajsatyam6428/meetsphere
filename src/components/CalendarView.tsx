import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Video,
  Download,
  Pencil,
  Trash2,
  Clock,
} from 'lucide-react';
import { ScheduledMeeting } from '../types/meetsphere';
import { apiUrl, formatMeetingTimeRange } from '../utils/storage';

interface CalendarViewProps {
  meetings: ScheduledMeeting[];
  onJoinMeeting: (code: string) => void;
  onScheduleAtDate: (date: Date) => void;
  onEditMeeting: (meeting: ScheduledMeeting) => void;
  onDeleteMeeting: (id: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  meetings,
  onJoinMeeting,
  onScheduleAtDate,
  onEditMeeting,
  onDeleteMeeting,
}) => {
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [selectedMeeting, setSelectedMeeting] = useState<ScheduledMeeting | null>(null);
  const today = useMemo(() => new Date(), []);

  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);

    return Array.from({ length: 35 }, (_, idx) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + idx);
      const dayMeetings = meetings.filter((m) => isSameDay(new Date(m.startTime), date));
      return {
        date,
        inMonth: date.getMonth() === month,
        isToday: isSameDay(date, today),
        meetings: dayMeetings,
      };
    });
  }, [cursorDate, meetings, today]);

  const shiftMonth = (delta: number) => {
    setCursorDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCursorDate(new Date())}
            className="px-3.5 py-1.5 rounded-xl border border-[#2D3743] bg-[#1E252C] text-sm font-medium text-white hover:border-[#15E8D8]"
          >
            Today
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="p-1.5 rounded-xl text-[#8A96A3] hover:bg-[#1E252C] hover:text-[#15E8D8]"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="p-1.5 rounded-xl text-[#8A96A3] hover:bg-[#1E252C] hover:text-[#15E8D8]"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          <h2 className="text-lg font-semibold text-white">
            {cursorDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onScheduleAtDate(new Date())}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#15E8D8] text-[#0B1418] text-sm font-semibold hover:bg-[#12CFC0] transition-colors"
        >
          <Plus className="w-4 h-4" />
          Schedule meeting
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        <div className="lg:col-span-3 rounded-2xl border border-[#2D3743] bg-[#1E252C] overflow-hidden">
          {/* Mobile Agenda View (< md) */}
          <div className="md:hidden divide-y divide-[#2D3743]">
            {monthCells
              .filter((c) => c.inMonth)
              .map((cell) => (
                <div
                  key={cell.date.toISOString()}
                  className="p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-7 h-7 inline-flex items-center justify-center rounded-full text-xs font-semibold ${
                          cell.isToday ? 'bg-[#15E8D8] text-[#0B1418]' : 'bg-[#161B21] text-white'
                        }`}
                      >
                        {cell.date.getDate()}
                      </span>
                      <span className="text-xs font-medium text-[#8A96A3]">
                        {cell.date.toLocaleDateString([], { weekday: 'short', month: 'short' })}
                      </span>
                    </div>
                    {cell.meetings.length > 0 && (
                      <div className="space-y-1 pl-9">
                        {cell.meetings.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSelectedMeeting(m)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                              selectedMeeting?.id === m.id
                                ? 'bg-[#15E8D8] text-[#0B1418]'
                                : 'bg-[#15E8D8]/15 text-[#15E8D8]'
                            }`}
                          >
                            {new Date(m.startTime).toLocaleTimeString([], {
                              hour: 'numeric',
                              minute: '2-digit',
                            })}{' '}
                            • {m.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const target = new Date(cell.date);
                      target.setHours(10, 0, 0, 0);
                      onScheduleAtDate(target);
                    }}
                    aria-label="Schedule on this day"
                    className="p-1.5 rounded-lg text-[#15E8D8] hover:bg-[#15E8D8]/15 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              ))}
          </div>

          {/* Tablet & Desktop 7-Column Grid (md+) */}
          <div className="hidden md:block">
            <div className="grid grid-cols-7 border-b border-[#2D3743] bg-[#161B21]">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="py-2.5 text-center text-xs font-medium text-[#8A96A3] uppercase tracking-wider"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-[#2D3743]">
              {monthCells.map((cell) => (
                <div
                  key={cell.date.toISOString()}
                  onClick={() => {
                    const target = new Date(cell.date);
                    target.setHours(10, 0, 0, 0);
                    onScheduleAtDate(target);
                  }}
                  className={`min-h-[108px] p-2 cursor-pointer transition-colors hover:bg-[#252E37] ${
                    cell.inMonth ? 'bg-[#1E252C]' : 'bg-[#161B21]/70'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`w-7 h-7 inline-flex items-center justify-center rounded-full text-xs font-semibold ${
                        cell.isToday
                          ? 'bg-[#15E8D8] text-[#0B1418]'
                          : cell.inMonth
                            ? 'text-white'
                            : 'text-[#6E7A87]'
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {cell.meetings.slice(0, 3).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMeeting(m);
                        }}
                        className={`w-full text-left px-2 py-1 rounded-md text-xs truncate font-medium transition-colors ${
                          selectedMeeting?.id === m.id
                            ? 'bg-[#15E8D8] text-[#0B1418]'
                            : 'bg-[#15E8D8]/15 text-[#15E8D8] hover:bg-[#15E8D8]/25'
                        }`}
                      >
                        {new Date(m.startTime).toLocaleTimeString([], {
                          hour: 'numeric',
                          minute: '2-digit',
                        })}{' '}
                        {m.title}
                      </button>
                    ))}
                    {cell.meetings.length > 3 && (
                      <span className="block text-[11px] text-[#8A96A3] px-1">
                        +{cell.meetings.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Selected Event Inspector */}
        <div className="rounded-2xl border border-[#2D3743] bg-[#1E252C] p-5 space-y-4">
          {selectedMeeting ? (
            <>
              <div>
                <span className="text-xs font-semibold text-[#15E8D8] uppercase tracking-wide">
                  Scheduled Event
                </span>
                <h3 className="text-base font-semibold text-white mt-1">
                  {selectedMeeting.title}
                </h3>
                <p className="flex items-center gap-1.5 text-xs text-[#8A96A3] mt-2">
                  <Clock className="w-3.5 h-3.5" />
                  {new Date(selectedMeeting.startTime).toLocaleDateString([], {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                  })}{' '}
                  • {formatMeetingTimeRange(selectedMeeting.startTime, selectedMeeting.durationMinutes)}
                </p>
                <p className="text-xs font-mono text-[#15E8D8] mt-1.5">
                  Code: {selectedMeeting.code}
                </p>
                {selectedMeeting.description && (
                  <p className="text-sm text-[#8A96A3] mt-3 leading-relaxed">
                    {selectedMeeting.description}
                  </p>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-[#2D3743]">
                <button
                  type="button"
                  onClick={() => onJoinMeeting(selectedMeeting.code)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#15E8D8] text-[#0B1418] text-sm font-semibold hover:bg-[#12CFC0]"
                >
                  <Video className="w-4 h-4" />
                  Join meeting
                </button>
                <a
                  href={apiUrl(`/api/meetings/${selectedMeeting.code}/ics`)}
                  download={`meetsphere-${selectedMeeting.code}.ics`}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[#2D3743] bg-[#161B21] text-sm font-medium text-white hover:border-[#15E8D8]"
                >
                  <Download className="w-4 h-4 text-[#8A96A3]" />
                  Export .ics invite
                </a>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onEditMeeting(selectedMeeting)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#2D3743] bg-[#161B21] text-xs font-medium text-white hover:border-[#15E8D8]"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteMeeting(selectedMeeting.id);
                      setSelectedMeeting(null);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#FF5A5F]/40 bg-[#FF5A5F]/10 text-xs font-medium text-[#FF8A8E] hover:bg-[#FF5A5F]/20"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="py-6 text-center space-y-2">
              <p className="text-sm font-medium text-white">Calendar Integration</p>
              <p className="text-xs text-[#8A96A3] leading-relaxed">
                Click any date to schedule a meeting, or select an existing event to join or export
                its .ics calendar file.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
