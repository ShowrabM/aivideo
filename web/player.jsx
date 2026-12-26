// এডিটরের লাইভ প্রিভিউ: রেন্ডারের একই টেমপ্লেট ব্রাউজারে চলে
import React, {createRef} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {Player, Thumbnail} from '@remotion/player';
import {Video, skinFor} from '../video/Video.jsx';
import {Thumb} from '../video/Thumb.jsx';
import {ICONS} from '../video/theme.jsx';

window.Studio = {
  icons: Object.keys(ICONS),
  icon: (n) => `<svg viewBox="0 0 32 32" aria-hidden="true">${ICONS[n] || ICONS['magnifying-glass-tilted-left']}</svg>`,
  skin: skinFor,
  player(el, on) {
    const root = createRoot(el), ref = createRef(); let wired;
    return {
      ref,
      set(props) {
        flushSync(() => root.render(<Player ref={ref} component={Video} inputProps={props} durationInFrames={Math.max(1, props.frames)} fps={30} compositionWidth={1080} compositionHeight={1920} style={{width: '100%', height: '100%'}} clickToPlay={false} spaceKeyToPlayOrPause={false} acknowledgeRemotionLicense />));
        if (!wired && ref.current) { wired = true; for (const e of ['frameupdate', 'play', 'pause', 'ended']) ref.current.addEventListener(e, (x) => on(e, x.detail)); }
      },
      close: () => root.unmount(),
    };
  },
  thumb(el) {
    const root = createRoot(el);
    return {set: (props) => root.render(<Thumbnail component={Thumb} inputProps={props} durationInFrames={1} fps={30} frameToDisplay={0} compositionWidth={1280} compositionHeight={720} style={{width: '100%'}} />), close: () => root.unmount()};
  },
};
