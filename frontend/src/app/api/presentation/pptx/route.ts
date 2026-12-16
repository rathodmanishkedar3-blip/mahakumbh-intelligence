import { NextResponse } from 'next/server';
import { collectServerlessPresentationSnapshot, generateFrontendPptxBuffer } from '@/lib/presentationGenerator';

export const dynamic = 'force-dynamic';

export async function GET() {
  const snapshot = collectServerlessPresentationSnapshot();
  const buf = await generateFrontendPptxBuffer(snapshot);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'Content-Disposition': 'attachment; filename="Kumbh360-Executive-Deck-2027.pptx"',
    },
  });
}
