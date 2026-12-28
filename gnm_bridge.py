"""Build the topology bridge and optional identity decoder. Google GNM v4 HEAD, Apache 2.0."""
import gzip, numpy as np
from pathlib import Path
d=np.load('weights/gnm_head.npz')
v=d['template_vertex_positions']
t=d['triangles']; q=d['quads']; g=d['vertex_groups']
split,ind=np.unique(np.column_stack([t.ravel(),d['triangle_uvs'].reshape(-1,2)]),axis=0,return_inverse=True)
assert np.array_equal(np.unique(split[:,0]),np.arange(len(v)))
mask=(g[[4,7,9,10,16]].max(0)>0)[q].all(1)
def mapping(f):
 ids=np.unique(f)
 edges=np.unique(np.sort(np.stack([f,np.roll(f,-1,1)],-1).reshape(-1,2),axis=1),axis=0)
 return np.concatenate([np.repeat(ids[:,None],4,1),np.tile(edges,(1,2)),f]).astype('<u2')
maps=[mapping(f) for f in (q[mask],q[(g[0,q]>0).all(1)&~mask],q[(g[8,q]>0).all(1)])]
assert [len(m) for m in maps]==[32891,28894,3689]
j=d['template_joint_positions']
with gzip.open('public/gnm-link.gz','wb',compresslevel=9) as f:
 for a in [np.array([len(split)],'<u4'),np.vstack([v,j]).astype('<f4'),split[:,0].astype('<u2'),ind.astype('<u2'),*maps]:f.write(a.tobytes())
b=np.concatenate([d['vertex_identity_basis'],d['joint_identity_basis']],axis=1)
s=np.max(np.abs(b),axis=(1,2))/32767
with gzip.open('gnm-identity.gz','wb',compresslevel=5) as f:
 f.write(s.astype('<f4').tobytes())
 for row,k in zip(b,s):f.write(np.rint(row/k).astype('<i2').tobytes())
