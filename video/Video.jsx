import React, {useRef} from 'react';
import {AbsoluteFill, Html5Audio, Img, OffthreadVideo, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT, SKINS, Plate, Trim} from './theme.jsx';
import {useQA} from './useQA.js';

const WIPE = 12;
const order = ['cream', 'green', 'turmeric'];
export const skinFor = (s, i) => SKINS[s.skin] || SKINS[s.type === 'hook' ? 'chili' : s.type === 'outro' ? 'chili' : order[i % 3 === 0 ? 2 : (i % 3) - 1]];

const usePop = (delay = 0) => {
  const f = useCurrentFrame(), {fps} = useVideoConfig();
  return spring({frame: f - delay, fps, config: {damping: 14, stiffness: 130}});
};
const Pop = ({delay = 0, children, style}) => {
  const p = usePop(delay);
  return <div style={{...style, opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * 70}px) scale(${0.85 + 0.15 * p})`}}>{children}</div>;
};
const Float = ({children, amp = 10}) => {
  const f = useCurrentFrame();
  return <div style={{transform: `translateY(${Math.sin(f / 18) * amp}px) rotate(${Math.sin(f / 26) * 2}deg)`}}>{children}</div>;
};

const H = ({children, size = 92, k, color}) => (
  <div data-qa="heading" style={{fontSize: size * k, fontWeight: 700, lineHeight: 1.28, textAlign: 'center', color, overflowWrap: 'normal'}}>{children}</div>
);
const Label = ({children, k, size = 54, color, align = 'center'}) => (
  <div data-qa="label" style={{flex: '1 1 0', minWidth: 0, fontSize: size * k, fontWeight: 700, lineHeight: 1.3, textAlign: align, color}}>{children}</div>
);

const Row = ({item, i, skin, k, n}) => (
  <Pop delay={10 + i * 12} style={{width: '100%'}}>
    <div style={{display: 'flex', alignItems: 'center', gap: 36, background: '#fff', borderRadius: 36, padding: n > 3 ? '18px 32px' : '26px 32px'}}>
      <Plate name={item.icon} size={n > 3 ? 130 : 160} ring={skin.accent} />
      <Label k={k} size={62} color={C.ink} align="left">{item.label}</Label>
    </div>
  </Pop>
);

const Body = ({s, skin, k}) => {
  const f = useCurrentFrame();
  const items = s.items || [];
  if (s.type === 'flow') return <>
    <Pop><H k={k} color={skin.fg} size={92}>{s.heading}</H></Pop>
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, width: '100%'}}>
      {items.slice(0, 3).map((it, i) => <React.Fragment key={i}>
        {i > 0 && <Pop delay={6 + i * 16}><svg width="60" height="54" viewBox="0 0 60 54"><path d={`M30 ${4 + Math.sin(f / 6) * 3}v30M12 28l18 20 18-20`} fill="none" stroke={skin.accent} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" /></svg></Pop>}
        <Row item={it} i={i} skin={skin} k={k} n={3} />
      </React.Fragment>)}
    </div></>;
  if (s.type === 'list') return <>
    <Pop><H k={k} color={skin.fg} size={92}>{s.heading}</H></Pop>
    <div style={{display: 'flex', flexDirection: 'column', gap: 26, width: '100%'}}>
      {items.slice(0, 4).map((it, i) => <Row key={i} item={it} i={i} skin={skin} k={k} n={items.length} />)}
    </div></>;
  if (s.type === 'compare') return <>
    <Pop><H k={k} color={skin.fg} size={92}>{s.heading}</H></Pop>
    <div style={{display: 'flex', gap: 36, width: '100%'}}>
      {[[s.bad, C.chili, 'cross-mark'], [s.good, '#1E8A5A', 'check-mark-button']].map(([x, col], i) => x && (
        <Pop key={i} delay={10 + i * 18} style={{flex: 1, minWidth: 0}}>
          <div style={{background: '#fff', borderRadius: 40, overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', height: 640}}>
            <div style={{background: col, color: '#fff', width: '100%', textAlign: 'center', fontSize: 50, fontWeight: 700, padding: '18px 0 12px'}}>{i ? 'এটা করুন' : 'এটা নয়'}</div>
            <div style={{margin: '44px 0 30px'}}><Plate name={x.icon} size={270} ring={col} /></div>
            <div style={{padding: '0 24px'}}><Label k={k} color={C.ink}>{x.label}</Label></div>
          </div>
        </Pop>))}
    </div></>;
  if (s.type === 'myth') return <>
    <Pop style={{width: '100%'}}><div style={{background: '#fff', borderRadius: 40, padding: '44px 48px', borderLeft: `22px solid ${C.chili}`}}>
      <Label k={k} size={44} color={C.chili} align="left">ভুল ধারণা</Label><Label k={k} size={72} color={C.ink} align="left">{s.myth}</Label></div></Pop>
    <Pop delay={28} style={{width: '100%'}}><div style={{background: '#fff', borderRadius: 40, padding: '44px 48px', borderLeft: '22px solid #1E8A5A'}}>
      <Label k={k} size={44} color="#1E8A5A" align="left">আসল কথা</Label><Label k={k} size={72} color={C.ink} align="left">{s.fact}</Label></div></Pop></>;
  return <>
    <Pop delay={s.type === 'hook' ? 0 : 6}><Float><Plate name={s.icon} size={s.type === 'hook' ? 600 : 500} ring={skin.accent} /></Float></Pop>
    <Pop delay={s.type === 'hook' ? 4 : 0}><H k={k} color={skin.fg} size={s.type === 'hook' ? 108 : 90}>{s.heading}</H></Pop>
    {s.sub && <Pop delay={16}><Label k={k} color={skin.fg}>{s.sub}</Label></Pop>}</>;
};

const Caption = ({captions}) => {
  const f = useCurrentFrame();
  const c = captions.find((x) => f >= x.from && f < x.to);
  if (!c) return null;
  const words = c.text.split(' ');
  const total = c.text.length;
  let seen = 0;
  const at = ((f - c.from) / (c.to - c.from)) * total;
  return (
    <div style={{position: 'absolute', left: 60, right: 60, bottom: 300, display: 'flex', justifyContent: 'center'}}>
      <div data-qa="caption" style={{background: '#13201B', color: '#fff', borderRadius: 26, padding: '20px 36px 14px', fontSize: 52, fontWeight: 700, lineHeight: 1.35, textAlign: 'center'}}>
        {words.map((w, i) => { const on = at >= seen; seen += w.length + 1; return <span key={i} style={{color: on ? C.turmeric : '#fff'}}>{w}{' '}</span>; })}
      </div>
    </div>
  );
};

const Scene = ({s, i, brand, last, qa}) => {
  const f = useCurrentFrame();
  const box = useRef(null);
  const skin = skinFor(s, i);
  const media = s.media;
  useQA(qa, box, s.id, (b) => b.scrollHeight > b.clientHeight + 24 /* বাংলা অক্ষরের নিচের অংশ */ || b.scrollWidth > b.clientWidth + 2
    || [...b.querySelectorAll('[data-qa]')].some((e) => e.scrollWidth > e.clientWidth + 2)
    || [...b.querySelectorAll('[style*="overflow: hidden"]')].some((e) => e.scrollHeight > e.clientHeight + 2));
  const r = i === 0 ? 150 : interpolate(f, [0, WIPE], [0, 125], {extrapolateRight: 'clamp'});
  const onMedia = Boolean(media);
  const fg = onMedia ? {...skin, fg: '#fff'} : skin;
  return (
    <AbsoluteFill style={{background: skin.bg, clipPath: `circle(${r}% at 50% 45%)`, fontFamily: FONT}}>
      {onMedia && <AbsoluteFill>
        {media.kind === 'video'
          ? <OffthreadVideo src={media.src} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />
          : <Img src={media.src} style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${1.04 + f * 0.0006})`}} />}
        <AbsoluteFill style={{background: 'linear-gradient(#0000 35%, #000c 78%)'}} />
      </AbsoluteFill>}
      <Trim color={skin.trim} /><Trim color={skin.trim} flip />
      <div style={{position: 'absolute', top: 96, left: 60, right: 60, height: 96, display: 'flex', alignItems: 'center', gap: 22}}>
        {brand.logo && <Img src={brand.logo} style={{height: 96, maxWidth: 260, objectFit: 'contain', background: '#fff', borderRadius: 20, padding: 8, boxSizing: 'border-box'}} />}
        <div style={{fontSize: 42, fontWeight: 700, color: fg.fg}}>{brand.name}</div>
      </div>
      <div ref={box} style={{position: 'absolute', top: 220, left: 70, right: 70, height: 1190, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: onMedia ? 'flex-end' : 'center', gap: 56}}>
        {onMedia ? <Pop><H k={s.k || 1} color="#fff">{s.heading || s.fact}</H></Pop> : <Body s={s} skin={skin} k={s.k || 1} />}
      </div>
      <Caption captions={s.captions || []} />
      {s.sourceLabel && <div style={{position: 'absolute', left: 60, right: 60, bottom: 210, textAlign: 'center', fontSize: 30, fontWeight: 500, color: fg.fg, opacity: 0.85, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>সূত্র: {s.sourceLabel}</div>}
      {last && <div style={{position: 'absolute', left: 0, right: 0, bottom: 150, textAlign: 'center', fontSize: 28, fontWeight: 500, color: fg.fg, opacity: 0.8}}>সচেতনতার জন্য তৈরি। এটি চিকিৎসকের পরামর্শ নয়।</div>}
    </AbsoluteFill>
  );
};

const Watermark = ({w}) => {
  const f = useCurrentFrame();
  // 'move' হলে প্রতি ৬ সেকেন্ডে জায়গা বদলায়, তাই কেটে বাদ দেওয়া কঠিন
  const pos = w.pos === 'move' ? ['tr', 'bl', 'br'][Math.floor(f / 180) % 3] : w.pos;
  return (
    <div style={{position: 'absolute', [pos[0] === 't' ? 'top' : 'bottom']: pos === 'tl' ? 196 : pos[0] === 't' ? 116 : 84, [pos[1] === 'l' ? 'left' : 'right']: 60, maxWidth: 520, opacity: w.opacity, display: 'flex', alignItems: 'center', gap: 12, fontFamily: FONT, fontSize: w.size, fontWeight: 700, lineHeight: 1.4, color: '#fff', textShadow: '0 0 6px #000a, 0 1px 3px #000c', whiteSpace: 'nowrap'}}>
      {w.logo && <Img src={w.logo} style={{height: w.size * 1.5}} />}{w.text}
    </div>
  );
};

export const Video = ({scenes, brand, voice, music, musicVolume = 0.16, qa = false, watermark = null}) => (
  <AbsoluteFill style={{background: '#000'}}>
    {scenes.map((s, i) => (
      <Sequence key={s.id} from={s.from} durationInFrames={s.frames + (i < scenes.length - 1 ? WIPE + 1 : 0)}>
        <Scene s={s} i={i} brand={brand} last={i === scenes.length - 1} qa={qa} />
      </Sequence>))}
    {watermark && <Watermark w={watermark} />}
    {voice && <Html5Audio src={voice} />}
    {music && <Html5Audio src={music} volume={voice ? musicVolume : 0.6} loop />}
  </AbsoluteFill>
);
