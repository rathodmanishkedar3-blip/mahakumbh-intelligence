import { NextResponse } from 'next/server';
import { collectServerlessPresentationSnapshot, generateFrontendPdfBuffer } from '@/lib/presentationGenerator';

export const dynamic = 'force-dynamic';

export async function GET() {
  const snapshot = collectServerlessPresentationSnapshot();
  const buf = await generateFrontendPdfBuffer(snapshot);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="Kumbh360-Executive-Deck-2027.pdf"',
    },
  });
}
