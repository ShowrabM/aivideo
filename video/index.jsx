import React from 'react';
import {registerRoot, Composition, Still} from 'remotion';
import {Video} from './Video.jsx';
import {Thumb} from './Thumb.jsx';

const demo = {
  scenes: [{id: 's1', type: 'hook', heading: 'নমুনা', icon: 'flatbread', from: 0, frames: 90, captions: []}],
  brand: {name: 'আমার চ্যানেল'}, frames: 90,
};

registerRoot(() => (
  <>
    <Composition id="Short" component={Video} width={1080} height={1920} fps={30} durationInFrames={90}
      defaultProps={demo} calculateMetadata={({props}) => ({durationInFrames: Math.max(1, props.frames)})} />
    <Still id="Thumb" component={Thumb} width={1280} height={720}
      defaultProps={{thumb: {text: 'নমুনা', icon: 'warning'}, brand: demo.brand}} />
  </>
));
