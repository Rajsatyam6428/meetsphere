import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Smartphone, X, Globe, Copy, Check, Loader2 } from 'lucide-react';
import { apiUrl, resolveEffectiveShareBase, safeJson } from '../utils/storage';

interface MobileAppModalProps {
  serverUrl?: string;
  onClose: () => void;
}

export const MobileAppModal: React.FC<MobileAppModalProps> = ({ serverUrl, onClose }) => {
  const [lanUrl, setLanUrl] = useState<string | null>(null);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [canonicalUrl, setCanonicalUrl] = useState<string>('https://meetsphere.com');
  const [namedTunnelConfigured, setNamedTunnelConfigured] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [tunnelBusy, setTunnelBusy] = useState(false);
  const [tunnelError, setTunnelError] = useState('');

  useEffect(() => {
    fetch(apiUrl('/api/server-info', serverUrl))
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (info?.lanUrls?.length) setLanUrl(info.lanUrls[0]);
        if (info?.publicUrl) setPublicUrl(info.publicUrl);
        if (info?.canonicalUrl) setCanonicalUrl(info.canonicalUrl);
        if (typeof info?.namedTunnelConfigured === 'boolean') {
          setNamedTunnelConfigured(info.namedTunnelConfigured);
        }
      })
      .catch(() => {});
  }, [serverUrl]);

  const mobileTargetUrl = resolveEffectiveShareBase({
    namedTunnelConfigured,
    canonicalUrl,
    serverUrl,
    publicUrl,
    lanUrl,
  });

  useEffect(() => {
    QRCode.toDataURL(mobileTargetUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#202124', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [mobileTargetUrl]);

  const enablePublicLink = async () => {
    setTunnelBusy(true);
    setTunnelError('');
    try {
      const resp = await fetch(apiUrl('/api/tunnel/start', serverUrl), { method: 'POST' });
      const data = await safeJson<{ publicUrl?: string; error?: string }>(resp);
      if (!resp.ok) throw new Error(data?.error || 'Could not start online HTTPS link.');
      if (data.publicUrl) setPublicUrl(data.publicUrl);
    } catch (err) {
      setTunnelError(err instanceof Error ? err.message : 'Unable to start online link.');
    } finally {
      setTunnelBusy(false);
    }
  };

  const copyMobileUrl = async () => {
    await navigator.clipboard.writeText(mobileTargetUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4 transition-opacity">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Get MeetSphere Mobile App"
        className="w-full max-w-lg max-h-[92dvh] rounded-t-2xl sm:rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl overflow-hidden flex flex-col animate-sheet-up sm:animate-modal-in"
      >
        <div className="px-6 py-4 border-b border-[#2D3743] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#15E8D8]" />
            <h2 className="text-lg font-semibold text-white">MeetSphere Mobile App</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mobile modal"
            className="p-1.5 rounded-xl text-[#8A96A3] hover:bg-[#252E37] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[85vh] overflow-y-auto">
          <div className="flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-[#2D3743] bg-[#161B21] p-4">
            <div className="bg-white p-2 rounded-xl border border-[#2D3743] shrink-0">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR code to open MeetSphere on mobile" className="w-36 h-36" />
              ) : (
                <div className="w-36 h-36 flex items-center justify-center text-xs text-[#5F6368]">
                  Loading QR...
                </div>
              )}
            </div>
            <div className="space-y-2 text-center sm:text-left">
              <p className="text-sm font-semibold text-white">
                Scan to open & install on your phone
              </p>
              <p className="text-xs text-[#8A96A3] leading-relaxed">
                MeetSphere installs directly on Android and iPhone as a full-screen mobile app with
                camera, mic, chat, polls, and live captions.
              </p>
              <p className="text-xs font-mono text-[#15E8D8] break-all">{mobileTargetUrl}</p>
              <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                <button
                  type="button"
                  onClick={copyMobileUrl}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#252E37] border border-[#2D3743] text-xs font-medium text-white hover:border-[#15E8D8]"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#15E8D8]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy link'}
                </button>
                {!serverUrl && !publicUrl && (
                  <button
                    type="button"
                    disabled={tunnelBusy}
                    onClick={() => void enablePublicLink()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#15E8D8] text-[#0B1418] text-xs font-semibold hover:bg-[#12CFC0]"
                  >
                    {tunnelBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" />
                    )}
                    {tunnelBusy ? 'Creating HTTPS...' : 'Use HTTPS (Recommended)'}
                  </button>
                )}
              </div>
              {tunnelError && <p className="text-xs text-[#FF8A8E]">{tunnelError}</p>}
            </div>
          </div>

          <div className="rounded-xl border border-[#15E8D8]/30 bg-[#15E8D8]/10 p-3.5 text-xs text-[#E2E8F0] leading-relaxed">
            <strong className="text-[#15E8D8]">Important for Mobile Camera & Mic:</strong> Android Chrome and iOS Safari
            require <strong>HTTPS</strong> for camera & microphone access. Click{' '}
            <em>Use HTTPS (Recommended)</em> above before scanning from a phone.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-[#2D3743] bg-[#161B21]/70 p-3.5 space-y-1.5">
              <p className="font-semibold text-white">Android (Chrome / Edge)</p>
              <ol className="list-decimal list-inside space-y-1 text-[#8A96A3]">
                <li>Scan the QR code to open MeetSphere.</li>
                <li>Tap <strong className="text-white">Install App</strong> or menu <strong className="text-white">⋮ → Install app</strong>.</li>
                <li>Launch MeetSphere from your home screen.</li>
              </ol>
            </div>
            <div className="rounded-xl border border-[#2D3743] bg-[#161B21]/70 p-3.5 space-y-1.5">
              <p className="font-semibold text-white">iPhone & iPad (Safari)</p>
              <ol className="list-decimal list-inside space-y-1 text-[#8A96A3]">
                <li>Open the HTTPS link in Safari.</li>
                <li>Tap the <strong className="text-white">Share</strong> icon at the bottom.</li>
                <li>Tap <strong className="text-white">Add to Home Screen</strong>.</li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
