import {useEffect, useState} from 'react';
import {continueRender, delayRender} from 'remotion';

// ফন্ট আর পাতার মাপ বসার পরে মাপতে হয়, নইলে মিথ্যা অ্যালার্ম আসে।
// শুধু QA-র ছবিতে চলে, আসল রেন্ডার ধীর করে না।
export const useQA = (on, ref, id, check) => {
  const [handle] = useState(() => (on ? delayRender('QA') : null));
  useEffect(() => {
    if (!on) return;
    (async () => {
      await Promise.all(['500', '700'].map((w) => document.fonts.load(`${w} 40px "Hind Siliguri"`, 'কA')));
      await document.fonts.ready;
      for (let i = 0; i < 40 && !ref.current?.clientWidth; i++) await new Promise((r) => setTimeout(r, 50));
      await new Promise((r) => setTimeout(r, 60));
      console.log(`[QA] ${ref.current?.clientWidth && !check(ref.current) ? 'ok' : 'overflow'} ${id}`);
    })().finally(() => continueRender(handle));
  }, []);
};
