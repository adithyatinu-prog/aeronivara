import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '../services/api';
import type { Citation } from '../types/aeronivara';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  mode?: string;
  citations?: Citation[];
}

const QUICK_QUESTIONS = [
  'What is happening with the aircraft?',
  'Are multiple failures connected?',
  'What information is missing?',
  'What changed recently in the timeline?',
  'Which reference document discusses this warning?',
];

export const AIAssistantPanel: React.FC = () => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'AeroNivara AI Explanation Engine ready. Ask about live telemetry, multi-fault relationships, missing information, or cited reference documents. Works offline with deterministic grounded reasoning (optional Ollama supported).',
      mode: 'deterministic_grounded',
    },
  ]);

  const submitQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setQuestion('');
    setLoading(true);
    try {
      const res = await api.askAI(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          mode: res.mode,
          citations: res.citations,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Error querying explanation engine: ${err instanceof Error ? err.message : 'Unknown error'}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="panel-surface rounded-lg p-3 flex flex-col gap-3 h-[540px]">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            AI Emergency Explanation Assistant
          </h3>
          <p className="text-[11px] text-slate-400">
            Grounded in live telemetry, dependency graph, timeline, and synthetic reference documents.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submitQuestion(q)}
            className="text-[11px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`rounded-lg p-2.5 text-xs whitespace-pre-wrap ${
              m.role === 'user'
                ? 'bg-cyan-500/10 border border-cyan-500/30 text-slate-100 ml-8'
                : 'bg-slate-950/80 border border-slate-800 text-slate-200 mr-4'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] uppercase text-slate-400 mb-1">
              <span>{m.role === 'user' ? 'Operator' : 'AeroNivara Assistant'}</span>
              {m.mode && <span className="font-mono-telemetry text-cyan-400">{m.mode}</span>}
            </div>
            <div>{m.text}</div>
            {m.citations && m.citations.length > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
                <div className="uppercase font-semibold text-cyan-300">Citations:</div>
                {m.citations.map((c, ci) => (
                  <div key={ci}>
                    • {c.document_name} (p.{c.page_number}, {c.section})
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(question);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about current faults, relationships, missing data, or references..."
          className="flex-1 bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          {loading ? 'Thinking...' : 'Ask'}
        </button>
      </form>
    </div>
  );
};
