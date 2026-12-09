import React, { useEffect, useState } from 'react';
import { Calendar, Clock, Copy, Check, Shield, Users, X, Download, Lock, Share2 } from 'lucide-react';
import { ScheduledMeeting } from '../types/meetsphere';
import {
  CANONICAL_PUBLIC_URL,
  apiUrl,
  buildMeetingShareUrl,
  resolveEffectiveShareBase,
  safeJson,
  shareOrCopyInvite,
} from '../utils/storage';

interface ScheduleModalProps {
  initialDate?: Date;
  editingMeeting?: ScheduledMeeting | null;
  organizerName: string;
  onClose: () => void;
  onSaved: (meeting: ScheduledMeeting) => void;
}

function toLocalDateInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toLocalTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  initialDate,
  editingMeeting,
  organizerName,
  onClose,
  onSaved,
}) => {
  const baseDate = editingMeeting
    ? new Date(editingMeeting.startTime)
    : initialDate || new Date(Date.now() + 60 * 60 * 1000);

  const [title, setTitle] = useState(editingMeeting?.title || '');
  const [dateStr, setDateStr] = useState(toLocalDateInput(baseDate));
  const [timeStr, setTimeStr] = useState(toLocalTimeInput(baseDate));
  const [durationMinutes, setDurationMinutes] = useState(editingMeeting?.durationMinutes || 45);
  const [description, setDescription] = useState(editingMeeting?.description || '');
  const [inviteesInput, setInviteesInput] = useState(
    editingMeeting?.invitees?.join(', ') || ''
  );
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(
    editingMeeting?.waitingRoomEnabled ?? false
  );
  const [meetingPassword, setMeetingPassword] = useState(editingMeeting?.password || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [savedMeeting, setSavedMeeting] = useState<ScheduledMeeting | null>(null);
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [lanBaseUrl, setLanBaseUrl] = useState<string | null>(null);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [canonicalUrl, setCanonicalUrl] = useState<string>(CANONICAL_PUBLIC_URL);
  const [namedTunnelConfigured, setNamedTunnelConfigured] = useState<boolean>(false);

  useEffect(() => {
    fetch(apiUrl('/api/server-info'))
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (info?.lanUrls?.length) setLanBaseUrl(info.lanUrls[0]);
        if (info?.publicUrl) setPublicUrl(info.publicUrl);
        if (info?.canonicalUrl) setCanonicalUrl(info.canonicalUrl);
        if (typeof info?.namedTunnelConfigured === 'boolean') {
          setNamedTunnelConfigured(info.namedTunnelConfigured);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Please enter a meeting title.');
      return;
    }

    const startTime = new Date(`${dateStr}T${timeStr}:00`);
    if (Number.isNaN(startTime.getTime())) {
      setError('Please choose a valid date and time.');
      return;
    }

    const invitees = inviteesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSubmitting(true);
    try {
      const url = editingMeeting
        ? apiUrl(`/api/meetings/${editingMeeting.id}`)
        : apiUrl('/api/meetings');
      const method = editingMeeting ? 'PATCH' : 'POST';
      const resp = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          startTime: startTime.toISOString(),
          durationMinutes,
          organizer: organizerName,
          invitees,
          waitingRoomEnabled,
          password: meetingPassword.trim() || undefined,
          status: 'scheduled',
        }),
      });
      const result = await safeJson<ScheduledMeeting & { error?: string }>(resp);
      if (!resp.ok) throw new Error(result?.error || 'Failed to save meeting.');
      setSavedMeeting(result);
      onSaved(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule meeting.');
    } finally {
      setSubmitting(false);
    }
  };

  const getWorkingUrl = (code: string, password?: string) => {
    const base = resolveEffectiveShareBase({
      namedTunnelConfigured,
      canonicalUrl,
      publicUrl,
      lanUrl: lanBaseUrl,
    });
    return buildMeetingShareUrl(code, password, base);
  };

  const copyInviteLink = async (meeting: ScheduledMeeting) => {
    const link = getWorkingUrl(meeting.code, meeting.password);
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareInvite = async (meeting: ScheduledMeeting) => {
    await shareOrCopyInvite({
      title: meeting.title,
      code: meeting.code,
      password: meeting.password,
      shareUrl: getWorkingUrl(meeting.code, meeting.password),
    });
    setShared(true);
    setTimeout(() => setShared(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4 transition-opacity">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingMeeting ? 'Edit meeting' : 'Schedule a meeting'}
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl animate-sheet-up sm:animate-modal-in"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#2D3743]">
          <h2 className="text-lg font-semibold text-white">
            {savedMeeting
              ? 'Meeting scheduled'
              : editingMeeting
                ? 'Edit meeting'
                : 'Schedule a meeting'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-xl text-[#8A96A3] hover:bg-[#252E37] hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {savedMeeting ? (
          <div className="p-6 space-y-5">
            <div className="rounded-xl bg-[#15E8D8]/10 border border-[#15E8D8]/30 p-4">
              <p className="text-sm font-medium text-[#15E8D8] mb-1">Ready for your calendar</p>
              <h3 className="text-base font-semibold text-white">{savedMeeting.title}</h3>
              <p className="text-sm text-[#8A96A3] mt-1">
                {new Date(savedMeeting.startTime).toLocaleString([], {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}{' '}
                ({savedMeeting.durationMinutes} min)
              </p>
              <p className="text-xs font-mono text-[#15E8D8] mt-2 break-all">
                {getWorkingUrl(savedMeeting.code, savedMeeting.password)}
              </p>
              <p className="text-xs font-mono text-white mt-1">
                Code: {savedMeeting.code}
                {savedMeeting.password ? ` • Password: ${savedMeeting.password}` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void shareInvite(savedMeeting)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#15E8D8] text-[#0B1418] text-sm font-semibold hover:bg-[#12CFC0] transition-colors"
              >
                <Share2 className="w-4 h-4" />
                {shared ? 'Shared!' : 'Share invite'}
              </button>
              <button
                type="button"
                onClick={() => void copyInviteLink(savedMeeting)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#2D3743] bg-[#161B21] text-white text-sm font-medium hover:border-[#15E8D8] transition-colors"
              >
                {copied ? <Check className="w-4 h-4 text-[#15E8D8]" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
              <a
                href={apiUrl(`/api/meetings/${savedMeeting.code}/ics`)}
                download={`meetsphere-${savedMeeting.code}.ics`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#2D3743] bg-[#161B21] text-white text-sm font-medium hover:border-[#15E8D8] transition-colors"
              >
                <Download className="w-4 h-4 text-[#8A96A3]" />
                Add to Calendar (.ics)
              </a>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#2D3743]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium text-[#15E8D8] hover:bg-[#15E8D8]/10 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="rounded-lg bg-[#FF5A5F]/15 border border-[#FF5A5F]/35 px-3.5 py-2.5 text-sm text-[#FF8A8E]">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                Meeting title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Q1 Product Planning"
                className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2.5 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-[#8A96A3] mb-1.5">
                  <Calendar className="w-3.5 h-3.5" /> Date
                </label>
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3 py-2 text-sm text-white focus:border-[#15E8D8] focus:outline-none"
                />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-[#8A96A3] mb-1.5">
                  <Clock className="w-3.5 h-3.5" /> Start time
                </label>
                <input
                  type="time"
                  value={timeStr}
                  onChange={(e) => setTimeStr(e.target.value)}
                  className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3 py-2 text-sm text-white focus:border-[#15E8D8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                  Duration
                </label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3 py-2 text-sm text-white focus:border-[#15E8D8] focus:outline-none"
                >
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                  <option value={90}>90 minutes</option>
                </select>
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-[#8A96A3] mb-1.5">
                <Users className="w-3.5 h-3.5" /> Invitees (comma-separated emails)
              </label>
              <input
                type="text"
                value={inviteesInput}
                onChange={(e) => setInviteesInput(e.target.value)}
                placeholder="alex@company.com, priya@company.com"
                className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                Agenda / notes (optional)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Topics to cover..."
                className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none resize-none"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-[#8A96A3] mb-1.5">
                <Lock className="w-3.5 h-3.5 text-[#15E8D8]" /> Meeting password (auto-generated if blank)
              </label>
              <input
                type="text"
                value={meetingPassword}
                onChange={(e) => setMeetingPassword(e.target.value)}
                placeholder="Auto-generate 6-digit PIN"
                className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2 text-sm font-mono text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
              />
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-[#2D3743] bg-[#161B21]/60 px-3.5 py-3 cursor-pointer hover:border-[#15E8D8]/40">
              <input
                type="checkbox"
                checked={waitingRoomEnabled}
                onChange={(e) => setWaitingRoomEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#15E8D8]"
              />
              <div>
                <div className="flex items-center gap-1.5 text-sm font-medium text-white">
                  <Shield className="w-4 h-4 text-[#15E8D8]" /> Enable Waiting Room
                </div>
                <p className="text-xs text-[#8A96A3] mt-0.5">
                  Guests must be admitted by the host before entering the meeting room.
                </p>
              </div>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#2D3743]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium text-[#8A96A3] hover:bg-[#252E37] hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-[#15E8D8] text-[#0B1418] text-sm font-semibold hover:bg-[#12CFC0] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Saving...' : editingMeeting ? 'Save changes' : 'Schedule meeting'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
