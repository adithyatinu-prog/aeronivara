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
      text: 'AeroNivara Explanation Assistant ready. Ask about live telemetry, multi-fault relationships, missing information, or cited reference documents. Works offline with deterministic grounded reasoning (optional Ollama supported).',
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
    <div className="panel-surface rounded-lg p-4 flex flex-col gap-3 h-[560px]">
      <div>
        <h3 className="text-xs font-semibold text-slate-900">
          Emergency Explanation Assistant
        </h3>
        <p className="text-[11px] text-slate-500">
          Grounded in live telemetry, dependency graph, timeline, and synthetic reference documents.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submitQuestion(q)}
            className="text-[11px] px-2.5 py-1 rounded-md bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition-colors cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`rounded-lg p-3 text-xs whitespace-pre-wrap ${
              m.role === 'user'
                ? 'bg-blue-50 border border-blue-200 text-slate-900 ml-10'
                : 'bg-slate-50 border border-slate-200 text-slate-800 mr-6'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] uppercase text-slate-500 mb-1">
              <span className="font-semibold">{m.role === 'user' ? 'Operator' : 'AeroNivara Assistant'}</span>
              {m.mode && <span className="font-mono-telemetry text-blue-700">{m.mode}</span>}
            </div>
            <div>{m.text}</div>
            {m.citations && m.citations.length > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-200 text-[11px] text-slate-600 space-y-1">
                <div className="font-semibold text-blue-700">Citations:</div>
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
          className="flex-1 bg-white border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="px-3.5 py-2 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          {loading ? 'Thinking...' : 'Ask'}
        </button>
      </form>
    </div>
  );
};
