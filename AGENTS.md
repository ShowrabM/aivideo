# Bangla Video Studio: notes for coding agents

Bangla food-safety awareness videos. The user reads Bangla: reply in simple Bangla. Keep everything free by default and light (2-core, 8GB PC).

- Run app: `npm start`. Tests: `npm test`. Sample render without any key: `npm run make -- sample`.
- Make a video from a script you wrote yourself (no Gemini text calls): write a JSON file, then `npm run make -- file.json`.
  Shape: `{topic, title, sources:[{id:"S1",title,year,journal,url,text}], scenes:[...], package?, silent?}`; see `server/sample.js` for a complete example and `writeScript` in `server/agents.js` for scene types. Without `package`, Gemini writes the titles.
- Read `skills/youtube/yt-script.md` and `yt-package.md` before writing scripts or titles. Their Python tools only match a-z; use `server/lint.js` for Bangla.
- Health claims need a real source you have opened. Never invent numbers or sources. Never present the channel as a doctor.
- Scene text overflow is detected in `video/Video.jsx` (`[QA] overflow`) and shrunk by `server/render.js`. New scene types must keep `data-qa` on text.
- AI output never reaches the renderer without `cleanScenes`; `ruleCheck` holds the no-AI safety rules.
- All Gemini calls go through `interactions()` in `server/llm.js`, which enforces the monthly cost cap (`server/cost.js`). Prices there need updating when Google changes them.
- Keyword numbers: only imported Keyword Planner CSVs are real search volume; never present scores as volume.
- Search suggestions use an unofficial Google endpoint and may stop working; everything must keep working without it.
- Editor: `web/editor.js` (timeline, inspector, tools) with a live preview from `web/player.jsx`, which runs the same `video/Video.jsx` in the browser. `videoProps` in `server/render.js` feeds both preview and render; add new visual settings there so they stay identical. Scene edits go through `arrange` in `server/pipeline.js`.
- Never commit `.env`, `data/`, `projects/` or `settings.json`.
