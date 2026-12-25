import React, { useEffect, useState } from 'react';
import { Upload, Search } from 'lucide-react';
import { api } from '../services/api';
import type { Citation, KBDocument } from '../types/aeronivara';

export const KnowledgeBasePanel: React.FC = () => {
  const [docs, setDocs] = useState<KBDocument[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Citation[]>([]);
  const [aircraftModel, setAircraftModel] = useState('Research Twin-Turboprop (Synthetic)');
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const loadDocs = async () => {
    try {
      setDocs(await api.listDocuments());
    } catch {
      // ignore initial error
    }
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setResults(await api.searchDocuments(query));
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadMsg('Uploading and indexing...');
    try {
      const meta = await api.uploadDocument(file, aircraftModel);
      setUploadMsg(`Indexed '${meta.document_name}' (${meta.page_count} page(s), ${meta.chunk_count} section(s)).`);
      await loadDocs();
    } catch (err) {
      setUploadMsg(`Upload failed: ${err instanceof Error ? err.message : 'Invalid file'}`);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="panel-surface rounded-lg p-3 flex flex-col gap-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Reference Knowledge Base (PDF / TXT / MD)
          </h3>
          <p className="text-[11px] text-slate-400">
            Bundled documents are synthetic research references. Uploaded documents are validated and never executed.
          </p>
        </div>

        <div className="flex flex-col gap-2 bg-slate-950/70 border border-slate-800 rounded p-2.5 text-xs">
          <label className="text-[11px] text-slate-400">Aircraft Model Tag</label>
          <input
            type="text"
            value={aircraftModel}
            onChange={(e) => setAircraftModel(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
          />
          <label className="inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer text-xs font-medium">
            <Upload className="w-3.5 h-3.5 text-cyan-400" />
            Upload Reference Document (.pdf, .txt, .md)
            <input type="file" accept=".pdf,.txt,.md" onChange={handleUpload} className="hidden" />
          </label>
          {uploadMsg && <div className="text-[11px] text-cyan-300">{uploadMsg}</div>}
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] uppercase font-semibold text-slate-400">
            Indexed Documents ({docs.length})
          </div>
          {docs.map((d) => (
            <div key={d.document_name} className="rounded border border-slate-800 bg-slate-950/60 p-2 text-xs">
              <div className="font-medium text-slate-200">{d.document_name}</div>
              <div className="text-[11px] text-slate-400">
                {d.aircraft_model} • {d.page_count} page(s) • {d.chunk_count} chunk(s) • {d.source_label}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="panel-surface rounded-lg p-3 flex flex-col gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
          Search Reference Passages (Page-Level Citations)
        </h3>
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. engine overtemperature, electrical bus, airspeed..."
            className="flex-1 bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" /> Search
          </button>
        </form>

        <div className="space-y-2 overflow-y-auto max-h-96">
          {results.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-800 rounded">
              Enter a query to retrieve cited passages.
            </div>
          ) : (
            results.map((r, i) => (
              <div key={i} className="rounded border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                <div className="flex items-center justify-between text-[11px] text-cyan-300 font-medium">
                  <span>{r.document_name} — Page {r.page_number}</span>
                  <span>Score: {r.score}</span>
                </div>
                <div className="text-[11px] text-slate-400 mb-1">
                  Section: {r.section} | Model: {r.aircraft_model}
                </div>
                <p className="text-slate-200">{r.excerpt}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
