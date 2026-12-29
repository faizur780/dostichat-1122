import { useState, type FormEvent } from 'react';
import { BarChart3, Calendar, Plus, Trash2, X } from 'lucide-react';
import type { EventPayload, PollPayload } from '../types/chat';

export function PollCreatorModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (payload: PollPayload) => void;
}) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanQ = question.trim();
    const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ) {
      setError('Poll question likhein.');
      return;
    }
    if (cleanOpts.length < 2) {
      setError('Kam az kam 2 options add karein.');
      return;
    }
    onCreate({ question: cleanQ.slice(0, 200), options: cleanOpts.slice(0, 6) });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-semibold text-[#111B21] dark:text-slate-100">
            <BarChart3 className="w-5 h-5 text-[#0B6E5C]" />
            Create Poll
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close poll modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Question
            </label>
            <input
              type="text"
              maxLength={200}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Aaj khane mein kya banayein?"
              className="w-full h-11 px-3.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] text-sm text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/40"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Options (2–6)
            </label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={80}
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 h-10 px-3 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] text-sm text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/40"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove option"
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 6 && (
              <button
                type="button"
                onClick={() => setOptions((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B6E5C] dark:text-[#7CD7C3] hover:underline cursor-pointer pt-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add option
              </button>
            )}
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 h-11 rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] text-white text-sm font-semibold cursor-pointer"
            >
              Send Poll
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function EventCreatorModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (payload: EventPayload) => void;
}) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Event name likhein.');
      return;
    }
    onCreate({
      title: cleanTitle.slice(0, 100),
      date: date.trim(),
      time: time.trim(),
      location: location.trim().slice(0, 140),
      description: description.trim().slice(0, 400),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-semibold text-[#111B21] dark:text-slate-100">
            <Calendar className="w-5 h-5 text-[#0B6E5C]" />
            Create Event
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close event modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Event Title
            </label>
            <input
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Friends Dinner / Cricket Match"
              className="w-full h-11 px-3.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] text-sm text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/40"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] text-sm text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Time
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] text-sm text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Location (optional)
            </label>
            <input
              type="text"
              maxLength={140}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Karachi / Online / Cafe Name"
              className="w-full h-10 px-3.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] text-sm text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/40"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Details (optional)
            </label>
            <textarea
              rows={2}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Extra info for friends…"
              className="w-full px-3.5 py-2 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] text-sm text-[#111B21] dark:text-slate-100 resize-none focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/40"
            />
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 h-11 rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] text-white text-sm font-semibold cursor-pointer"
            >
              Send Event
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
