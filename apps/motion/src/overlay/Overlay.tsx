import React from 'react';
import { clamp, leave, settle } from '../motion/easing';
import { CAPTIONS, NOTES, type Cue } from './roteiro';

const Line: React.FC<{ cue: Cue; t: number; size: number; top: number; note?: boolean }> = ({ cue, t, size, top, note }) => {
  if (t < cue.from - 0.06 || t >= cue.to) return null;
  const i = settle(clamp((t - cue.from + 0.06) / 0.22));
  const o = leave(clamp((t - cue.to + 0.12) / 0.12));
  const ink = cue.dark ? '#0b0b0d' : '#f4f4f2';
  return (
    <div style={{ position: 'absolute', left: 70, right: 70, top: cue.top ?? top, display: 'flex', justifyContent: 'center', opacity: i * (1 - o), transform: `translateY(${(1 - i) * 22 - o * 14}px)` }}>
      <span style={{ font: `${size}px/1.2 ${note ? 'ArchivoM' : 'ArchivoB'}`, color: ink, opacity: note && !cue.plate ? 0.72 : 1, textAlign: 'center', textWrap: 'balance', ...(note && !cue.plate ? {} : { padding: note ? '6px 20px 8px' : '10px 28px 13px', borderRadius: 26, background: cue.dark ? '#f6f6f4d9' : '#08080cb0' }) }}>{cue.text}</span>
    </div>
  );
};

export const Overlay: React.FC<{ t: number; captions: boolean }> = ({ t, captions }) => (
  <>
    {captions && CAPTIONS.map((c) => <Line key={c.from} cue={c} t={t} size={46} top={1520} />)}
    {NOTES.map((c) => <Line key={c.from} cue={c} t={t} size={27} top={1612} note />)}
  </>
);
