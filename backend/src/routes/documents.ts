import { Router } from 'express';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM documents_intelligence ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
  res.json({
    documents: rows.map((r) => ({
      id: r.id,
      filename: r.filename,
      fileType: r.file_type,
      byteSize: Number(r.byte_size),
      summary: r.summary,
      extractedSections: JSON.parse(String(r.extracted_sections_json || '[]')),
      uploadedBy: r.uploaded_by,
      createdAt: r.created_at,
    })),
  });
});

router.post('/analyze', (req: AuthedRequest, res) => {
  const rawName = typeof req.body?.filename === 'string' ? req.body.filename : typeof req.body?.fileName === 'string' ? req.body.fileName : '';
  const filename = rawName.trim();
  const content = typeof req.body?.content === 'string' ? req.body.content : '';
  const byteSize = Number(req.body?.byteSize || Buffer.byteLength(content, 'utf8'));

  if (!filename) {
    res.status(400).json({ error: 'filename is required' });
    return;
  }

  const ext = filename.split('.').pop()?.toLowerCase() || 'txt';
  const cleanText = content.replace(/[^\x20-\x7E\r\n]/g, ' ').trim();
  const lines = cleanText
    .split(/\r?\n/)
    .map((l: string) => l.trim())
    .filter((l: string) => l.length > 3);

  const sections =
    lines.length > 0
      ? lines.slice(0, 8).map((line: string, i: number) => ({
          heading: `Section ${i + 1}`,
          excerpt: line.slice(0, 220),
        }))
      : [
          {
            heading: 'Binary / Document Header',
            excerpt: `Uploaded ${filename} (${ext.toUpperCase()}, ${byteSize} bytes). Text extraction ready for OCR/PDF parser adapter.`,
          },
        ];

  const summary =
    lines.length > 0
      ? `Extracted ${lines.length} readable lines from ${filename} (${ext.toUpperCase()}). Primary topics: ${lines
          .slice(0, 2)
          .join(' • ')
          .slice(0, 200)}`
      : `Ingested ${filename} (${ext.toUpperCase()}, ${byteSize} bytes). Binary container registered for grounded inspection.`;

  const id = `DOC-${Date.now().toString().slice(-5)}`;
  const now = new Date().toISOString();
  const db = getDb();

  db.prepare(`
    INSERT INTO documents_intelligence (id, filename, file_type, byte_size, summary, extracted_sections_json, uploaded_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, filename, ext, byteSize, summary, JSON.stringify(sections), req.user!.username, now);

  recordAuditLog(req.user!, 'DOCUMENT_ANALYZED', 'document', id, { filename, ext });
  res.status(201).json({
    document: { id, filename, fileType: ext, byteSize, summary, extractedSections: sections, uploadedBy: req.user!.username, createdAt: now },
  });
});

router.post('/ask', (req, res) => {
  const documentId = typeof req.body?.documentId === 'string' ? req.body.documentId : '';
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().toLowerCase() : '';
  if (!documentId || !question) {
    res.status(400).json({ error: 'documentId and question are required' });
    return;
  }

  const db = getDb();
  const doc = db.prepare('SELECT * FROM documents_intelligence WHERE id = ?').get(documentId) as
    | Record<string, unknown>
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }

  const sections = JSON.parse(String(doc.extracted_sections_json || '[]')) as Array<{ heading: string; excerpt: string }>;
  const qWords = question.split(/\s+/).filter((w: string) => w.length > 2);
  const matched = sections.filter((s) => qWords.some((w: string) => s.excerpt.toLowerCase().includes(w)));

  const answer =
    matched.length > 0
      ? `Grounded match in ${doc.filename}: ${matched.map((m) => `[${m.heading}] "${m.excerpt}"`).join(' ')}`
      : `No exact keyword match found for "${question}" in ${doc.filename}. Summary: ${doc.summary}`;

  res.json({ answer, citations: matched });
});

export default router;
