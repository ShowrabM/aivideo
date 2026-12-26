import React, {useRef} from 'react';
import {AbsoluteFill, Img} from 'remotion';
import {C, FONT, Plate, Icon, Trim} from './theme.jsx';
import {useQA} from './useQA.js';

const looks = {
  chili: [C.chili, '#fff', C.turmeric, '#A92B18'], green: [C.green, '#fff', C.turmeric, '#08382A'], turmeric: [C.turmeric, C.ink, C.chili, C.chili],
};
export const Thumb = ({thumb, brand, qa = false}) => {
  const [bg, fg, accent, trim] = looks[thumb.color] || looks.chili;
  const box = useRef(null);
  useQA(qa, box, 'thumb', (b) => b.scrollHeight > b.clientHeight + 24 || b.scrollWidth > b.clientWidth + 2);
  return (
    <AbsoluteFill style={{background: bg, fontFamily: FONT}}>
      {thumb.photo && <><Img src={thumb.photo} style={{position: 'absolute', right: 0, width: 760, height: 720, objectFit: 'cover'}} /><AbsoluteFill style={{background: `linear-gradient(90deg, ${bg} 42%, ${bg}00 72%)`}} /></>}
      <Trim color={trim} width={1280} />
      <div ref={box} style={{position: 'absolute', left: 60, top: 90, width: 640, height: 500, display: 'flex', alignItems: 'center'}}>
        <div style={{fontSize: 158 * (thumb.k || 1), fontWeight: 700, lineHeight: 1.18, color: fg}}>{thumb.text}</div>
      </div>
      {!thumb.photo && <div style={{position: 'absolute', right: 50, top: 96}}><Plate name={thumb.icon} size={540} ring={accent} /></div>}
      <div style={{position: 'absolute', right: 40, bottom: 36}}><Icon name={thumb.badge || 'warning'} size={190} /></div>
      <div style={{position: 'absolute', left: 60, bottom: 40, display: 'flex', alignItems: 'center', gap: 18, fontSize: 40, fontWeight: 700, color: fg}}>
        {brand.logo && <Img src={brand.logo} style={{height: 76, background: '#fff', borderRadius: 16, padding: 6, boxSizing: 'border-box'}} />}{brand.name}
      </div>
    </AbsoluteFill>
  );
};
