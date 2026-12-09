import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Download,
  Copy,
  Check,
  X,
  FileText,
  Film,
  CheckCircle2,
  ListChecks,
} from 'lucide-react';
import { MeetingHistoryRecord } from '../types/meetsphere';
import { formatDuration, getRecordingBlob } from '../utils/storage';

interface HistoryDetailModalProps {
  record: MeetingHistoryRecord;
  onClose: () => void;
}

export const HistoryDetailModal: React.FC<HistoryDetailModalProps> = ({ record, onClose }) => {
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    if (record.recordingId) {
      getRecordingBlob(record.recordingId)
        .then((blob) => {
          if (blob) {
            url = URL.createObjectURL(blob);
            setRecordingUrl(url);
          }
        })
        .catch(() => {});
    }
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [record.recordingId]);

  const copySummary = async () => {
    const s = record.summary;
    const text = [
      `# ${record.title} (${record.code})`,
      `Date: ${new Date(record.startedAt).toLocaleString()}`,
      `Duration: ${formatDuration(record.durationSeconds)}`,
      '',
      '## Overview',
      s?.overview || '',
      '',
      '## Key Decisions',
      ...(s?.decisions || []).map((d) => `- ${d}`),
      '',
      '## Action Items',
      ...(s?.actionItems || []).map((a) => `- ${a}`),
    ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4 transition-opacity">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Meeting summary and recording"
        className="w-full max-w-3xl max-h-[92dvh] sm:max-h-[90vh] rounded-t-2xl sm:rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl flex flex-col overflow-hidden animate-sheet-up sm:animate-modal-in"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#2D3743]">
          <div>
            <h2 className="text-lg font-semibold text-white">{record.title}</h2>
            <p className="text-xs text-[#8A96A3] mt-0.5">
              {new Date(record.startedAt).toLocaleString([], {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}{' '}
              • {formatDuration(record.durationSeconds)} • {record.participants.length} participant(s)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copySummary}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#2D3743] bg-[#161B21] text-xs font-medium text-white hover:border-[#15E8D8]"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#15E8D8]" /> : <Copy className="w-3.5 h-3.5 text-[#8A96A3]" />}
              {copied ? 'Copied' : 'Copy summary'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="p-1.5 rounded-xl text-[#8A96A3] hover:bg-[#252E37] hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {recordingUrl && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Film className="w-4 h-4 text-[#15E8D8]" />
                  Meeting Recording
                </h3>
                <a
                  href={recordingUrl}
                  download={`meetsphere-${record.code}.webm`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15E8D8] hover:underline"
                >
                  <Download className="w-3.5 h-3.5" /> Download .webm
                </a>
              </div>
              <video
                src={recordingUrl}
                controls
                className="w-full rounded-xl bg-[#161B21] max-h-72 border border-[#2D3743]"
              />
            </section>
          )}

          {record.summary && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Sparkles className="w-4 h-4 text-[#15E8D8]" />
                  AI Meeting Summary
                </h3>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#15E8D8]/15 text-[#15E8D8] font-medium">
                  {record.summary.engine}
                </span>
              </div>

              <p className="text-sm text-[#E2E8F0] leading-relaxed bg-[#161B21] border border-[#2D3743] rounded-xl p-4">
                {record.summary.overview}
              </p>

              {record.summary.topics && record.summary.topics.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {record.summary.topics.map((topic) => (
                    <span
                      key={topic}
                      className="px-2.5 py-1 rounded-full border border-[#2D3743] bg-[#161B21] text-xs text-[#8A96A3] font-medium"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#2D3743] bg-[#161B21]/60 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#8A96A3] mb-2.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#15E8D8]" /> Key Decisions
                  </h4>
                  <ul className="space-y-2 text-sm text-[#E2E8F0]">
                    {record.summary.decisions.map((item, i) => (
                      <li key={i} className="leading-snug">
                        • {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[#2D3743] bg-[#161B21]/60 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#8A96A3] mb-2.5">
                    <ListChecks className="w-3.5 h-3.5 text-[#15E8D8]" /> Action Items
                  </h4>
                  <ul className="space-y-2 text-sm text-[#E2E8F0]">
                    {record.summary.actionItems.map((item, i) => (
                      <li key={i} className="leading-snug">
                        • {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          )}

          <section className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <FileText className="w-4 h-4 text-[#8A96A3]" />
              Transcript ({record.transcript?.length || 0})
            </h3>
            {record.transcript && record.transcript.length > 0 ? (
              <div className="divide-y divide-[#2D3743] rounded-xl border border-[#2D3743] bg-[#161B21]">
                {record.transcript.map((entry) => (
                  <div key={entry.id} className="px-4 py-3 text-sm">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="font-medium text-[#15E8D8]">{entry.speakerName}</span>
                      <span className="text-xs text-[#8A96A3]">
                        {new Date(entry.timestamp).toLocaleTimeString([], {
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-[#E2E8F0] leading-relaxed">{entry.text}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#8A96A3] italic">
                No transcript segments were recorded for this session.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
