# Voiceover. Put your own vo/01.wav ... vo/10.wav in place to replace; only missing files are generated.
# Voice: Piper en_US-ljspeech-medium (pip install piper-tts). PIPER_MODEL = path to the .onnx file.
import json,os,sys,wave,soundfile as sf
from piper import PiperVoice
v=PiperVoice.load(sys.argv[1] if len(sys.argv)>1 else os.environ['PIPER_MODEL'])
os.makedirs('vo',exist_ok=True)
for i,s in enumerate(json.load(open('scenes.json')),1):
    f=f'vo/{i:02}.wav'
    if not os.path.exists(f):
        with wave.open(f,'wb') as w: v.synthesize_wav(s['vo'],w)
    print(i,round(sf.info(f).duration,1))
