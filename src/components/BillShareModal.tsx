import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Phone,
  Share2,
} from 'lucide-react';
import {
  BillData,
  buildBillWhatsAppText,
  buildWhatsAppBillUrl,
  generateBillPng,
  sanitizePhoneForWhatsApp,
} from '../lib/billGenerator';
import { BottomSheetModal } from './BottomSheetModal';

interface BillShareModalProps {
  bill: BillData | null;
  onClose: () => void;
}

export const BillShareModal: React.FC<BillShareModalProps> = ({ bill, onClose }) => {
  const [phone, setPhone] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [filename, setFilename] = useState('MS_Namkeen_Bill.png');
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState('');

  useEffect(() => {
    if (!bill) {
      setImageUrl('');
      setImageBlob(null);
      setShareNote('');
      return;
    }
    setPhone(bill.customerPhone || '');
    setCopied(false);
    setShareNote('');

    let cancelled = false;
    setGenerating(true);
    generateBillPng(bill)
      .then((res) => {
        if (cancelled) return;
        setImageUrl(res.dataUrl);
        setImageBlob(res.blob);
        setFilename(res.filename);
      })
      .catch((err) => {
        if (!cancelled) {
          setShareNote(err instanceof Error ? err.message : 'Unable to generate bill image.');
        }
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [bill]);

  if (!bill) return null;

  const billText = buildBillWhatsAppText({ ...bill, customerPhone: phone });
  const waUrl = buildWhatsAppBillUrl(phone, billText);
  const hasValidPhone = sanitizePhoneForWhatsApp(phone).length >= 10;

  const handleNativeImageShare = async () => {
    if (!imageBlob) return;
    setShareNote('');
    try {
      const file = new File([imageBlob], filename, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: `${bill.businessName} Bill ${bill.billNo}`,
          text: billText,
        });
        setShareNote('Bill image shared successfully.');
      } else {
        setShareNote(
          'Direct image share is not supported on this browser. Tap "Download PNG" and attach it in WhatsApp, or tap "Open WhatsApp Chat".',
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.toLowerCase().includes('abort')) {
        setShareNote('Could not open share sheet. Use Download PNG or Open WhatsApp Chat below.');
      }
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(billText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShareNote('Could not copy automatically. Long-press to copy text.');
    }
  };

  return (
    <BottomSheetModal
      open={Boolean(bill)}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title={`Bill Ready · ${bill.billNo}`}
      subtitle={`Generated for ${bill.customerName}. Share image directly on WhatsApp or download PNG.`}
    >
      <div className="space-y-4">
        {/* Phone Number Input for WhatsApp */}
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Customer WhatsApp Number
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g., 9825011223"
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-mono bg-[#FAF8FC] border border-[#DCD4E6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
            />
          </div>
          {!hasValidPhone && (
            <p className="mt-1 text-[11px] text-amber-700">
              Add a 10-digit mobile number to open the customer&apos;s WhatsApp chat directly.
            </p>
          )}
        </div>

        {/* Bill Image Preview */}
        <div className="bg-[#F4F1F8] border border-[#E6DFEF] rounded-2xl p-2.5 flex items-center justify-center min-h-[200px] overflow-hidden">
          {generating ? (
            <div className="text-xs font-medium text-stone-600 py-10">
              Generating crisp MS Namkeen bill image...
            </div>
          ) : imageUrl ? (
            <img
              src={imageUrl}
              alt={`${bill.businessName} Bill ${bill.billNo}`}
              className="w-full h-auto max-h-[380px] object-contain rounded-xl shadow-sm bg-white"
            />
          ) : (
            <div className="text-xs text-red-700 py-8">Could not preview bill image.</div>
          )}
        </div>

        {shareNote && (
          <div className="text-xs text-stone-700 bg-[#FAF8FC] border border-[#E6DFEF] rounded-xl px-3.5 py-2.5 leading-relaxed">
            {shareNote}
          </div>
        )}

        {/* Primary Share Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>{hasValidPhone ? 'WhatsApp Customer' : 'Open WhatsApp'}</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
          </a>

          <button
            type="button"
            disabled={!imageBlob || generating}
            onClick={handleNativeImageShare}
            className="min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#2B0854] to-[#41107B] hover:opacity-95 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-50"
          >
            <Share2 className="w-4 h-4 text-[#F5D042] shrink-0" />
            <span>Share Bill Image</span>
          </button>
        </div>

        {/* Secondary Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          {imageUrl ? (
            <a
              href={imageUrl}
              download={filename}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCD4E6] bg-white hover:bg-[#FAF8FC] text-stone-800 text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Download PNG</span>
            </a>
          ) : (
            <span className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E7E4DC] bg-stone-50 text-stone-400 text-xs font-semibold inline-flex items-center justify-center gap-2">
              <Download className="w-4 h-4 shrink-0" />
              <span>Download PNG</span>
            </span>
          )}

          <button
            type="button"
            onClick={handleCopyText}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCD4E6] bg-white hover:bg-[#FAF8FC] text-stone-800 text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-emerald-700">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" />
                <span>Copy Bill Text</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-600 hover:text-stone-900 border border-[#E7E4DC] rounded-xl"
        >
          Done
        </button>
      </div>
    </BottomSheetModal>
  );
};
