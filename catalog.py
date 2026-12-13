"""Discover CC candidates, then package only recordings reviewed by a human."""
import json, sys, re, hashlib, subprocess
from pathlib import Path
from urllib.parse import quote, urlparse
import numpy as np
import librosa
import requests

def license_ok(url):
    u=urlparse(url)
    return u.hostname=='creativecommons.org' and bool(re.fullmatch(r'/(?:publicdomain/zero/1\.0|licenses/by/[1-4]\.0)/?',u.path))

def api(url, **params):
    r=requests.get(url,params=params,timeout=40)
    r.raise_for_status()
    return r.json()

def discover():
    seen=set()
    results=[]
    for subject,genre in [('hip hop','Хип-хоп'),('trap','Трэп'),('rhythm and blues','R&B'),('phonk','Фонк')]:
        q='mediatype:audio AND subject:"'+subject+'" AND (licenseurl:*creativecommons.org/licenses/by/* OR licenseurl:*creativecommons.org/publicdomain/zero/*)'
        docs=api('https://archive.org/advancedsearch.php',q=q,output='json',rows=25,**{'fl[]':'identifier'})['response']['docs']
        for doc in docs:
            ident=quote(doc['identifier'],safe='')
            if ident in seen: continue
            seen.add(ident)
            try:
                meta=api('https://archive.org/metadata/'+ident)
                m=meta['metadata']
                lic=m.get('licenseurl','')
                if not isinstance(lic,str) or not license_ok(lic): continue
                for f in meta['files']:
                    if not f['name'].lower().endswith('.mp3'): continue
                    results.append(dict(title=f.get('title',f['name']),artist=f.get('artist',m.get('creator','')),album=m.get('title',genre),genre=genre,license=lic,source='https://archive.org/details/'+ident,audio='https://archive.org/download/'+ident+'/'+quote(f['name'],safe='/'),approved=False))
            except (requests.RequestException,KeyError) as err: print(ident,err)
    Path('candidates.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))

def analyze(path):
    y,sr=librosa.load(path,sr=22050,duration=241)
    duration=len(y)/sr
    if not 35<=duration<=240: raise ValueError('duration outside 35–240 s')
    tempo,beats=librosa.beat.beat_track(y=y,sr=sr,units='time')
    bpm=float(np.ravel(tempo)[0])
    if len(beats)<32 or not 55<=bpm<=205: raise ValueError('beat detection')
    stable=float(np.quantile(np.abs(np.diff(beats)-60/bpm),.85))<.055
    chroma=librosa.feature.chroma_stft(y=y,sr=sr).mean(axis=1)
    profiles=[[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],
              [6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17]]
    _,key=max((np.corrcoef(chroma,np.roll(p,i))[0,1],(i+9 if mode==0 else i)%12) for mode,p in enumerate(profiles) for i in range(12))
    energy=round(np.clip(bpm*.4+np.mean(librosa.feature.rms(y=y))*190,1,100))
    return dict(bpm=round(bpm,3),key=key,energy=energy,stable=stable,duration=duration,first=float(beats[0]))

def build():
    dest=Path('public/audio')
    dest.mkdir(parents=True,exist_ok=True)
    records=[]
    for item in json.loads(Path('approved.json').read_text()):
        if item.get('approved') is not True: continue
        if not license_ok(item['license']) or not item['audio'].startswith('https://archive.org/download/') or not item['source'].startswith('https://archive.org/details/'): raise ValueError(item)
        if not all(isinstance(item.get(k),str) and item[k].strip() for k in ['artist','title','album','genre']): raise ValueError('complete credits before import')
        ident='a'+hashlib.sha256(item['audio'].encode()).hexdigest()[:16]
        if any(t['id']==ident for t in records): continue
        path=Path(ident+'.part.mp3')
        try:
            with requests.get(item['audio'],stream=True,timeout=60) as r:
                r.raise_for_status()
                with path.open('wb') as out:
                    for part in r.iter_content(65536):
                        out.write(part)
                        if out.tell()>24000000: raise ValueError('file too large')
            meta=analyze(path)
            start=float(item.get('downbeat',meta.pop('first')))
            meta['stable']=meta['stable'] and 'downbeat' in item
            if not 0<=start<min(16,meta['duration']-20): raise ValueError('invalid downbeat')
            bars=int((meta['duration']-start)*meta['bpm']/240)
            if meta['stable']: meta['duration']=bars*240/meta['bpm']
            else: start=0
            target=dest/(ident+'.mp3')
            subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(path),'-ss',str(start),'-t',str(meta['duration']),'-vn','-af','loudnorm=I=-16:TP=-2:LRA=11','-ar','44100','-ac','2','-b:a','160k',str(target)],check=True)
            record={k:item[k] for k in ['title','artist','album','genre','license','source']}
            records.append(dict(record,**meta,id=ident,audio='audio/'+target.name))
        finally: path.unlink(missing_ok=True)
    if len(records)<2: raise ValueError('at least two verified recordings required')
    Path('public/catalog.json').write_text(json.dumps(records,ensure_ascii=False,indent=2))

if __name__=='__main__':
    {'discover':discover,'build':build}[sys.argv[1]]()