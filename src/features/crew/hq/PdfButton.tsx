// "PDF": downloads a report of one piece of crew work. jsPDF loads only when pressed.
import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { downloadReport, type Report } from './report';
import { Btn } from './ui';

export function PdfButton({ build, label = 'PDF', tone = 'soft' }: { build: () => Report; label?: string; tone?: 'soft' | 'ghost' }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Btn tone={tone} disabled={busy} aria-label={`${label}: download a report`} onClick={async () => {
      setBusy(true);
      try { await downloadReport(build()); } catch { toast({ title: 'Could not make the PDF', description: 'Try again in a moment.', variant: 'destructive' }); } finally { setBusy(false); }
    }}><FileDown className="h-4 w-4" aria-hidden />{busy ? 'Making…' : label}</Btn>
  );
}
