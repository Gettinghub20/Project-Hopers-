import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import {
  loadFeedbackEntries,
  saveFeedbackEntry,
  type FeedbackEntry,
} from '../game/progression';

interface FeedbackModalProps {
  onClose: () => void;
}

export function FeedbackModal({ onClose }: FeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackEntry['category']>('bug');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [entries, setEntries] = useState<FeedbackEntry[]>(() =>
    loadFeedbackEntries(),
  );
  const [copied, setCopied] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;
    const next = saveFeedbackEntry({
      category,
      summary: summary.trim(),
      details: details.trim(),
    });
    setEntries(next);
    setSummary('');
    setDetails('');
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard?.writeText(JSON.stringify(entries, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 7, 10, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
    >
      <div className="w-full max-w-lg bg-[#0f1217] border border-[#323842] p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#252b34] pb-3 mb-4">
          <h2
            id="feedback-modal-title"
            className="font-display text-xl font-bold uppercase tracking-wider text-[#f0ece3]"
          >
            Playtest Feedback &amp; Bug Log
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback"
            className="w-8 h-8 flex items-center justify-center text-[#9d988e] hover:text-[#ece7de] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-4 gap-1.5">
            {(['bug', 'movement', 'visual', 'idea'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`py-1.5 text-[11px] font-mono-tabular uppercase tracking-wider border cursor-pointer ${
                  category === cat
                    ? 'bg-[#e02458] text-[#fff4f7] border-[#ff7aa2] font-bold'
                    : 'bg-[#151920] text-[#b4bac4] border-[#2b313c]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Short summary (e.g., Ledge grab near east fence)"
            maxLength={100}
            className="w-full px-3 py-2 bg-[#141820] border border-[#2d333d] text-sm text-[#ece7de] placeholder-[#68707d] focus:outline-none focus:border-[#ff3b74]"
          />

          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Details, repro steps, or tuning thoughts..."
            rows={3}
            maxLength={500}
            className="w-full px-3 py-2 bg-[#141820] border border-[#2d333d] text-sm text-[#ece7de] placeholder-[#68707d] focus:outline-none focus:border-[#ff3b74]"
          />

          <div className="flex items-center justify-between gap-2">
            <button
              type="submit"
              className="px-4 py-2 bg-[#e02458] hover:bg-[#ff3b74] text-[#fff4f7] font-display font-bold text-sm uppercase tracking-wider cursor-pointer"
            >
              Save Note Locally
            </button>
            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleCopyJson}
                className="px-3 py-2 bg-[#151920] hover:bg-[#1e242e] border border-[#2d333c] text-xs font-mono-tabular uppercase tracking-wider text-[#dfd9ce] flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#63d4b4]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied JSON' : `Export JSON (${entries.length})`}
              </button>
            )}
          </div>
        </form>

        {entries.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[#252b34] space-y-2 max-h-48 overflow-y-auto">
            {entries.slice(0, 6).map((item) => (
              <div key={item.id} className="p-2.5 bg-[#13171f] border border-[#232934] text-xs">
                <div className="flex items-center justify-between text-[10px] font-mono-tabular uppercase text-[#ff477e]">
                  <span>{item.category}</span>
                  <span className="text-[#737b87]">{item.createdAt.slice(0, 10)}</span>
                </div>
                <div className="text-[#ece7de] font-medium mt-0.5">{item.summary}</div>
                {item.details && <div className="text-[#959ca8] mt-0.5">{item.details}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
