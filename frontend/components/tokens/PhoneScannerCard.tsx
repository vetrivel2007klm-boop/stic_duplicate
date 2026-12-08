'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { tokenFetch } from '@/lib/tokens/actions';

interface ScannerLink {
  path: string;
  label: string;
  hint: string;
  url: string;
  qr: string;
}

const LINKS = [
  { label: 'Token scanner', hint: 'Mess counter: scan a member to issue a meal token', path: '/food-mobile-scan?mode=token' },
  { label: 'Food list intake', hint: 'Night desk: scan members onto tonight\'s food list (no tokens)', path: '/food-mobile-scan?mode=intake' },
];

/** Links (with QR codes) for scanning with a phone camera. Phones need an https address for the camera to work. */
export default function PhoneScannerCard() {
  const [links, setLinks] = useState<ScannerLink[]>([]);
  const [origin, setOrigin] = useState('');
  const [secure, setSecure] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let base = window.location.origin;
      try {
        // Prefer the public/tunnel address when one is running, so phones off the LAN can reach it.
        const res = await tokenFetch('/api/tokens/tunnel-status');
        const body = await res.json().catch(() => null);
        if (body?.url) base = String(body.url).replace(/\/$/, '');
      } catch {
        /* use the current address */
      }
      const built = await Promise.all(
        LINKS.map(async (l) => ({ ...l, url: `${base}${l.path}`, qr: await QRCode.toDataURL(`${base}${l.path}`, { margin: 1, width: 160 }) }))
      );
      if (cancelled) return;
      setOrigin(base);
      setSecure(base.startsWith('https://') || base.includes('localhost'));
      setLinks(built);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!links.length) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="font-bold text-slate-800 text-base">📱 Scan with a phone</h3>
          <p className="text-xs text-slate-500 mt-0.5">Open on a phone signed in as staff. Scans show up here live.</p>
        </div>
        <span className="text-[11px] text-slate-400 font-mono truncate max-w-[40%]">{origin}</span>
      </div>
      {!secure && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Phone cameras only work on an https address. Start HTTPS (<code>docker compose --profile https up -d</code>) or a tunnel (<code>npm run tunnel</code>), then reload this page.
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-4">
        {links.map((l) => (
          <div key={l.path} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.qr} alt={`${l.label} QR code`} className="w-24 h-24 shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold text-sm text-slate-800">{l.label}</div>
              <div className="text-xs text-slate-500 mb-1">{l.hint}</div>
              <a href={l.url} target="_blank" rel="noreferrer" className="text-xs text-indigo-600 hover:underline break-all">
                Open link
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
