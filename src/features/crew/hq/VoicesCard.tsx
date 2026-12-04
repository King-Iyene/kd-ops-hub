// VOICES: pick a voice for each agent, hear it, and switch on the natural voices (free, in the browser).
import { useEffect, useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { CrewAgent } from '../crewDb';
import { preview } from '../voice';
import {
  BROWSER_VOICE, NEURAL_VOICES, loadNeural, neuralWanted, readSpeed, readVoiceMap, setSpeed, setVoiceChoice, useNeuralState, voiceChoice,
} from '../voiceEngine';
import { Btn, Chip, Eyebrow, HqCard } from './ui';

export function VoicesCard({ agents }: { agents: CrewAgent[] }) {
  const engine = useNeuralState();
  const [map, setMap] = useState(readVoiceMap);
  const [speed, setSpeedState] = useState(readSpeed);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);

  useEffect(() => { if (neuralWanted()) void loadNeural(); }, []);

  const pick = (slug: string, id: string) => { setVoiceChoice(slug, id); setMap(readVoiceMap()); };
  const hear = async (a: CrewAgent) => {
    setPlaying(a.id);
    try { await preview(a.slug, voiceChoice(a.slug, map), a.name.split(' ')[0]); } finally { setPlaying(null); }
  };

  return (
    <HqCard flat className="hq-pad">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Eyebrow>Voices</Eyebrow>
          <p className="mt-1 text-sm text-muted-foreground">Give each agent their own voice, then hear them or talk to them. Free: nothing is sent to a paid service.</p>
        </div>
        <Btn tone="soft" onClick={() => setOpen((v) => !v)} aria-expanded={open}>{open ? 'Hide voices' : 'Choose voices'}</Btn>
      </div>
      {open ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3">
            {engine.status === 'ready' ? <Chip tone="ok">Natural voices on</Chip> : null}
            {engine.status === 'loading' ? <Chip tone="signal" role="status">Downloading the voices: {Math.round(engine.progress * 100)}%</Chip> : null}
            {engine.status === 'error' ? <Chip tone="risk" role="status">Could not start: basic browser voices in use</Chip> : null}
            {engine.status === 'off' || engine.status === 'error' ? (
              <Btn tone="go" onClick={() => void loadNeural()}>Turn on natural voices (one time, about 90 MB)</Btn>
            ) : null}
            <label className="ml-auto flex items-center gap-2 text-sm">
              Speed
              <input type="range" min={0.8} max={1.3} step={0.05} value={speed} aria-label="Speaking speed"
                onChange={(e) => { const n = Number(e.target.value); setSpeedState(n); setSpeed(n); }} />
              <span className="w-10 text-xs text-muted-foreground">{speed.toFixed(2)}x</span>
            </label>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {agents.map((a) => (
              <li key={a.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-border p-2">
                <span className="w-20 shrink-0 truncate text-sm font-semibold">{a.name.split(' ')[0]}</span>
                <select
                  value={voiceChoice(a.slug, map)}
                  onChange={(e) => pick(a.slug, e.target.value)}
                  aria-label={`Voice for ${a.name}`}
                  className="hq-focus h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm"
                >
                  <optgroup label="Natural">
                    {NEURAL_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                  </optgroup>
                  <option value={BROWSER_VOICE}>Basic browser voice</option>
                </select>
                <Btn tone="soft" onClick={() => void hear(a)} disabled={playing === a.id} aria-label={`Hear ${a.name}`}><Volume2 className="h-4 w-4" />Hear</Btn>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </HqCard>
  );
}
