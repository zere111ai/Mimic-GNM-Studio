"""Mimic Studio – legacy ComfyUI nodes, local inference only."""
import os
import re
import sys
import subprocess
import tempfile
from pathlib import Path
from uuid import uuid4
import numpy as np
from PIL import Image
import folder_paths
from .rig import encode

HERE = Path(__file__).resolve().parent
WEB_DIRECTORY = './web'
TYPE = 'MIMIC_GNM_IDENTITY'
STYLE = (['Azure','Silver'],)


def fit(frames, mode, strength):
    root = Path(os.environ.get('MIMIC_GNM_DIR') or Path(folder_paths.models_dir)/'gnm')
    for line in (HERE/'SHA256SUMS.txt').read_text().splitlines():
        target = root / line.split('gnm/',1)[1]
        if not target.is_file():
            raise FileNotFoundError(f'缺少权重 / Missing {target}. Extract Mimic-GNM-Models.zip into ComfyUI/models.')
    import comfy.model_management as mm
    with tempfile.TemporaryDirectory(prefix='mimic-') as tmp:
        work = Path(tmp)
        for i, frame in enumerate(frames):
            mm.throw_exception_if_processing_interrupted()
            if hasattr(frame,'detach'):
                frame = frame.detach().float().cpu().numpy()
            image = Image.fromarray((np.clip(frame[:,:,:3],0,1)*255+.5).astype('uint8'))
            image.thumbnail((1024,1024),Image.Resampling.LANCZOS)
            image.save(work/f'frame{i:04}.png',compress_level=1)
        with (work/'log.txt').open('wb') as log:
            p = subprocess.Popen([sys.executable,'-u',str(HERE/'worker.py'),str(root),tmp,mode],
                                 stdout=log,stderr=subprocess.STDOUT,env=dict(os.environ,PYTHONUTF8='1'))
            try:
                while p.poll() is None:
                    mm.throw_exception_if_processing_interrupted()
                    try: p.wait(timeout=.4)
                    except subprocess.TimeoutExpired: pass
            finally:
                if p.poll() is None:
                    p.kill()
                    p.wait()
        if p.returncode:
            msg = (work/'log.txt').read_text('utf8',errors='replace')
            raise RuntimeError('Mimic GNM worker failed. Check deps and RAM.\n'+
                               '\n'.join(x for x in msg.splitlines() if not x.startswith('INFO:'))[-1800:])
        with np.load(work/'result.npz') as result:
            ids = result['ids']
            coeff = np.median(ids,axis=0)*np.float32(strength)
            return dict(model=str(root/'gnm-v4'/'gnm_head.npz'),coeff=coeff,
                        used=len(ids),total=len(frames),mode=mode,indices=result['indices'])


class Base:
    CATEGORY = 'Mimic/Head'
    FUNCTION = 'run'
    RETURN_TYPES = (TYPE,)
    RETURN_NAMES = ('identity',)


STRENGTH = ('FLOAT',dict(default=1.,min=0.,max=1.3,step=.01))


class Video(Base):
    @classmethod
    def INPUT_TYPES(cls):
        return dict(required=dict(images=('IMAGE',),samples=('INT',dict(default=12,min=1,max=96)),strength=STRENGTH))

    def run(self, images, samples, strength):
        if not len(images): raise ValueError('No video frames')
        indices = np.linspace(0,len(images)-1,min(len(images),samples),dtype=int)
        return (fit([images[int(i)] for i in indices],'video',strength),)


class Reference(Base):
    @classmethod
    def INPUT_TYPES(cls):
        return dict(required=dict(image=('IMAGE',),strength=STRENGTH),
                    optional={f'image_{i}': ('IMAGE',) for i in range(2,6)})

    def run(self, image, strength, **ports):
        frames = [frame for batch in [image]+[ports[k] for k in sorted(ports) if ports[k] is not None]
                  for frame in batch]
        if not 1 <= len(frames) <= 5: raise ValueError('请提供 1–5 张同一人的照片 / Use 1–5 portraits')
        return (fit(frames,'photos',strength),)


class Preview(Base):
    OUTPUT_NODE = True
    @classmethod
    def INPUT_TYPES(cls):
        return dict(required=dict(identity=(TYPE,),style=STYLE))

    def run(self, identity, style):
        name = 'Mimic_'+uuid4().hex+'.glb'
        dest = Path(folder_paths.get_temp_directory())/name
        dest.parent.mkdir(exist_ok=True, parents=True)
        dest.write_bytes(encode(identity,style,False))
        return dict(ui=dict(mimic=[dict(filename=name,type='temp',subfolder='',
                        used=identity['used'],total=identity['total'])]),result=(identity,))


class Export(Base):
    OUTPUT_NODE = True
    RETURN_TYPES = ('STRING','STRING')
    RETURN_NAMES = ('glb_path','identity_path')
    @classmethod
    def INPUT_TYPES(cls):
        return dict(required=dict(identity=(TYPE,),filename=('STRING',dict(default='Character')),style=STYLE))

    def run(self, identity, filename, style):
        label = re.sub(r'[^\w-]+','_',filename.strip())[:60] or 'Character'
        dest = Path(folder_paths.get_output_directory())/'Mimic'/(label+'_'+uuid4().hex[:10])
        dest.mkdir(parents=True)
        glb, native = dest/'character.glb', dest/'identity.npz'
        glb.write_bytes(encode(identity,style,True))
        np.savez(native,identity=identity['coeff'],version='gnm_head_v4',mode=identity['mode'],
                 used=identity['used'],total=identity['total'],valid_samples=identity['indices'])
        return dict(ui=dict(mimic_file=[dict(filename=glb.name,type='output',
            subfolder='Mimic/'+dest.name,used=identity['used'],total=identity['total'])]),
            result=(str(glb),str(native)))


NODE_CLASS_MAPPINGS = dict(MimicGNMVideo=Video,MimicGNMReference=Reference,
                           MimicGNMPreview=Preview,MimicGNMExport=Export)
NODE_DISPLAY_NAME_MAPPINGS = dict(MimicGNMVideo='Mimic GNM Video Identity · 视频建模',
    MimicGNMReference='Mimic GNM Reference Identity · 参考图建模',
    MimicGNMPreview='Mimic GNM Preview · 三维预览',MimicGNMExport='Mimic Export Rigged GLB · 导出绑定')
