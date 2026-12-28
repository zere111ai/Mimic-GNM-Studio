"""One short-lived CPU process per batch. stdin RGB crops, stdout mesh deltas."""
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent / '.gmr-runtime'))
from ai_edge_litert.interpreter import Interpreter

def predict(images):
    model = Interpreter(model_path='weights/gmr.tflite', num_threads=2)
    run = model.get_signature_runner('inference')
    return np.stack([run(color_image=image[None])['identity.coefficients'][0] for image in images])

def convert(coefficients):
    d=np.load('weights/gnm_head.npz')
    v=d['template_vertex_positions'];g=d['vertex_groups'];q=d['quads']
    # Google GNM OpenXR Head v4.0, Copyright 2026 Google LLC, Apache 2.0.
    # Extract the mask, mouth and sockets, then refine the quad surface.
    import json
    take=(g[[4,7,9,10,16]].max(0)>0)
    faces=q[take[q].all(1)]
    skin=(g[4,faces].min(1)>0)
    ids,F=np.unique(faces,return_inverse=True)
    F=F.reshape(-1,4)
    N=len(ids)
    edges=np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2)
    E,idx,counts=np.unique(np.sort(edges,axis=1),axis=0,return_inverse=True,return_counts=True)
    idx=idx.reshape(-1)
    J=idx.reshape(-1,4)+N
    K=np.arange(len(F))+N+len(E)
    Q=np.stack([F,J,np.broadcast_to(K[:,None],F.shape),np.roll(J,1,1)],-1).reshape(-1,4)
    def refine(p):
     a=p[ids]
     centers=a[F].mean(1)
     mid=a[E].mean(1)
     b=mid.copy()
     np.add.at(b,idx,centers.repeat(4,0)*.5)
     b[counts==2]*=.5
     b[counts==1]=mid[counts==1]
     avg=np.zeros_like(a)
     np.add.at(avg,E.flatten(),mid.repeat(2,0))
     avg/=np.bincount(E.flatten())[:,None]
     smooth=a*.52+avg*.48
     boundary=np.unique(E[counts==1])
     smooth[boundary]=a[boundary]
     return np.concatenate([smooth,b,centers])
    # Same rest vertices and topology as OpenXR; retain the original asymmetric basis.
    B=d['vertex_identity_basis']
    changes=(coefficients @ B.reshape(len(B),-1)).reshape(-1,len(v),3)
    rest=refine(v)*1000
    mask=g[4]>0
    eyes=d['template_joint_positions'][[3,2]]*1000
    joints=coefficients @ d['joint_identity_basis'].reshape(len(B),-1)
    for delta, offsets in zip(changes,joints.reshape(-1,4,3)):
        target=v+delta
        scale=np.ptp(v[mask,1])/np.ptp(target[mask,1])
        centers=eyes+offsets[[3,2]]*1000
        def align(p):
            return (p-centers.mean(0))*scale+eyes.mean(0)
        diff=align(refine(target)*1000)-rest
        out=np.r_[diff.ravel(),(align(centers)-eyes).ravel()]
        if not np.isfinite(out).all() or abs(out).max()>100:
            raise ValueError('Invalid geometry')
        sys.stdout.buffer.write(np.rint(out*100).astype('<i2').tobytes())

if __name__=='__main__':
    batch=np.frombuffer(sys.stdin.buffer.read(),dtype=np.uint8).reshape(-1,252,252,3)
    convert(predict(batch))
