'use client';

import { ArrowUpFromLine, Eye, Mountain, Swords } from 'lucide-react';

import { useNumberFormat, useT } from '@/i18n';
import { FACTION_COLOR, factionKey } from '@/lib/palette';
import { commandField, useBattlefield } from '@/map/three/battlefield/store';
import { useSimulation } from '@/simulation/store';

const BUTTON = 'inline-flex items-center gap-1.5 rounded-[3px] border border-line bg-ink-900/85 px-2.5 py-1.5 text-xs text-fg-2 backdrop-blur-sm hover:border-accent/60 hover:text-fg';

/** The way down to the battlefield, and what the reader needs once there. In the film only the caption stays. */
export function BattlefieldPanel({ cinematic }: { cinematic: boolean }) {
  const t = useT();
  const nf = useNumberFormat();
  const { phase, placeId, people, focus, strength, ratio, altitude } = useBattlefield();
  const data = useSimulation((s) => s.data);
  if (phase !== 'field') {
    if (cinematic) return null;
    return (
      <div className="absolute left-[64px] top-3 z-20">
        <button type="button" disabled={phase === 'diving'} onClick={() => commandField({ type: 'dive' })} className={`${BUTTON} disabled:opacity-60`}>
          <Swords size={14} className="text-accent" aria-hidden />
          {t('Enter the battlefield')}
        </button>
      </div>
    );
  }
  const place = placeId ? data?.placeById.get(placeId)?.name : null;
  const scale = ratio === 1 ? t('1 figure = 1 soldier') : t('1 figure = {n} soldiers', { n: ratio });
  if (cinematic) return <p className="pointer-events-none absolute bottom-[17%] right-4 z-30 font-mono text-2xs text-white/70 [text-shadow:0_1px_3px_#000]">{scale}</p>;
  return (
    <section className="absolute left-[64px] top-14 z-20 flex max-h-[calc(100%-13rem)] w-[calc(100%-76px)] flex-col gap-2 sm:top-3 sm:w-[17rem]" aria-label={place ?? t('Open country')}>
      <div className="rounded-[3px] border border-line bg-ink-900/85 p-2 backdrop-blur-sm sm:p-3">
        <h2 className="font-display text-base leading-tight text-fg">{place ?? t('Open country')}</h2>
        <p className="mt-1 font-mono text-sm tabular-nums">
          <span style={{ color: '#ff8d80' }}>{nf.format(strength.empire)}</span>
          <span className="px-1.5 text-fg-4">vs</span>
          <span style={{ color: '#6fe0ba' }}>{nf.format(strength.allied)}</span>
        </p>
        <p className="mt-1 text-xs text-fg-3">{scale} · {nf.format(altitude)} m</p>
        <p className="mt-1 hidden text-xs text-fg-3 sm:block">{t('Numbers from the record. The arrangement on the ground is reconstructed.')}</p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button type="button" className={BUTTON} onClick={() => commandField({ type: 'view', view: 'overview' })}><Mountain size={13} aria-hidden />{t('Overview')}</button>
          <button type="button" className={BUTTON} onClick={() => commandField({ type: 'view', view: 'line' })}><Eye size={13} aria-hidden />{t('Front rank')}</button>
          <button type="button" className={BUTTON} onClick={() => commandField({ type: 'leave' })}><ArrowUpFromLine size={13} aria-hidden />{t('Back to the atlas')}</button>
        </div>
      </div>
      {people.length ? (
        <ul className="flex min-h-0 shrink-0 overflow-x-auto sm:block sm:shrink sm:overflow-y-auto rounded-[3px] border border-line bg-ink-900/85 p-1.5 backdrop-blur-sm">
          {people.map((p) => {
            const card = data?.characterById.get(p.id)?.photocard;
            return (
              <li key={p.id} className="shrink-0">
                <button type="button" aria-pressed={focus === p.id} aria-label={p.name} onClick={() => commandField({ type: 'person', id: p.id })} className={`flex w-full items-center gap-2 rounded-[2px] px-1.5 py-1 text-left text-xs hover:bg-ink-600 ${focus === p.id ? 'bg-ink-600 text-fg' : 'text-fg-2'}`}>
                  {card ? <img src={card.thumb} alt="" width={24} height={24} className="h-6 w-6 rounded-full object-cover object-top" /> : <span className="h-6 w-6 rounded-full bg-ink-500" aria-hidden />}
                  <span className="hidden min-w-0 flex-1 truncate sm:block">{p.name}</span>
                  <span className="hidden h-2 w-2 rounded-full sm:block" style={{ background: FACTION_COLOR[factionKey(p.faction)] }} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
