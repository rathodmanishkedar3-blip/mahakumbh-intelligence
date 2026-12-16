'use client';

import React, { useEffect, useState } from 'react';
import { FileText, HelpCircle, Send, Upload } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { SimulatedTag } from '@/components/ui/Badges';
import type { DocumentIntelItem } from '@/types';

export function DocumentIntelligencePanel() {
  const [docs, setDocs] = useState<DocumentIntelItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadDocs = () => {
    apiFetch<{ documents: DocumentIntelItem[] }>('/documents')
      .then((res) => {
        const list = res.documents || [];
        setDocs(list);
        if (list.length > 0 && !selectedId) setSelectedId(list[0].id);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const text = await file.text().catch(() => '');
      const res = await apiFetch<{ document: DocumentIntelItem }>('/documents/analyze', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          byteSize: file.size,
          content: text.slice(0, 24000),
        }),
      });
      loadDocs();
      if (res.document) setSelectedId(res.document.id);
    } finally {
      setUploading(false);
    }
  };

  const askQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !question.trim()) return;
    setAnswer('Analyzing extracted document sections...');
    try {
      const res = await apiFetch<{ answer: string }>('/documents/ask', {
        method: 'POST',
        body: JSON.stringify({ documentId: selectedId, question }),
      });
      setAnswer(res.answer);
    } catch (err: unknown) {
      setAnswer(err instanceof Error ? err.message : 'Unable to answer question');
    }
  };

  const activeDoc = docs.find((d) => d.id === selectedId);

  return (
    <div className="enterprise-card rounded-md p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mono-border pb-3">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-mono-white" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Document Intelligence & Grounded Q&A (PDF / DOCX / XLSX / PPTX / CSV / TXT)
            </h2>
            <SimulatedTag />
          </div>
          <p className="mt-0.5 text-[11px] text-mono-grey">
            Upload operational directives, sector SOPs, or manifest spreadsheets for structured extraction & grounded Q&A.
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-mono-white px-3 py-1.5 text-xs font-medium text-mono-black hover:opacity-90">
          <Upload className="h-3.5 w-3.5" />
          {uploading ? 'Extracting...' : 'Upload Document'}
          <input
            type="file"
            accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.json"
            onChange={handleFile}
            className="hidden"
          />
        </label>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-1.5 lg:col-span-4">
          <div className="font-mono text-[10px] uppercase text-mono-grey">Ingested Documents ({docs.length})</div>
          {docs.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setSelectedId(d.id);
                setAnswer(null);
              }}
              className={`w-full rounded border p-2.5 text-left text-xs transition-colors ${
                d.id === selectedId
                  ? 'border-mono-white bg-mono-elevated text-mono-white'
                  : 'border-mono-border bg-mono-surface text-mono-grey hover:text-mono-white'
              }`}
            >
              <div className="truncate font-semibold">{d.filename}</div>
              <div className="mt-0.5 font-mono text-[10px] uppercase opacity-75">
                {d.fileType} · {d.byteSize} B
              </div>
            </button>
          ))}
        </div>

        <div className="space-y-3 lg:col-span-8">
          {activeDoc && (
            <div className="rounded border border-mono-border bg-mono-surface p-3 text-xs">
              <div className="font-mono text-[10px] uppercase text-mono-grey">Extracted Summary</div>
              <p className="mt-1 text-mono-white">{activeDoc.summary}</p>
              <div className="mt-2.5 space-y-1 border-t border-mono-border pt-2">
                {activeDoc.extractedSections.slice(0, 4).map((sec) => (
                  <div key={sec.heading} className="text-[11px] text-mono-grey">
                    <span className="font-mono font-semibold text-mono-white">{sec.heading}:</span> {sec.excerpt}
                  </div>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={askQuestion} className="flex gap-2">
            <div className="relative flex-1">
              <HelpCircle className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mono-grey" />
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a grounded question about this document..."
                className="w-full rounded border border-mono-border bg-mono-surface py-1.5 pl-8 pr-3 text-xs text-mono-white focus:border-mono-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded bg-mono-white px-3 py-1.5 text-xs font-medium text-mono-black"
            >
              <Send className="h-3.5 w-3.5" /> Ask
            </button>
          </form>

          {answer && (
            <div className="rounded border border-mono-border bg-mono-card p-3 text-xs text-mono-white">
              <span className="mr-1.5 font-mono text-[10px] uppercase text-emerald-400">Grounded Answer:</span>
              {answer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
