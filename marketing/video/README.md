# CallLead product video
Output: public/video/ (MP4, poster, captions). Screens are the real portal UI with demo data.

## Rebuild
Needs Node, Python 3, ffmpeg and the Inter font (path is set in render.py).
    npm ci && npm i --no-save playwright@1.63.0 && npx playwright install chromium
    pip install piper-tts soundfile numpy pillow
    NEXT_PUBLIC_SUPABASE_URL=http://demo.supabase.test NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=demo npx next build
    cd marketing/video && mkdir -p shots && node capture.mjs ../..
    python3 voice.py /path/en_US-ljspeech-medium.onnx
    python3 render.py
That build uses dummy settings. Never deploy it; Vercel builds with your real ones.

Voice model: vits-piper-en_US-ljspeech-medium from the "tts-models" release of github.com/k2-fsa/sherpa-onnx.

## Your own voice
Record vo/01.wav ... vo/10.wav (lines are in scenes.json), then run render.py. Timing follows the audio.
To change a line: edit scenes.json, delete that wav, run voice.py and render.py.
