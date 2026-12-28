import numpy as np
d=np.load(__import__('sys').argv[1])
v=d['template_vertex_positions'];g=d['vertex_groups'];e=d['expression_basis'];q=d['quads']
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
P=refine(v)*1000-[0,271,92]
# Local curvature for soft cavity shading
A,B,C,D=Q.T
norm=np.zeros_like(P)
np.add.at(norm,Q.flatten(),np.cross(P[C]-P[A],P[D]-P[B]).repeat(4,0))
norm/=np.maximum(1e-9,np.linalg.norm(norm,axis=1,keepdims=True))
ao=np.ones(len(P))
p=P.copy()
for i in range(12):
 avg=np.zeros_like(P)
 np.add.at(avg,Q.flatten(),p[np.roll(Q,1,1)].reshape(-1,3))
 avg/=np.bincount(Q.flatten(),minlength=len(p)).clip(1)[:,None]
 p=(p+avg)/2
ao=np.clip(1-((p-P)*norm).sum(1)*.42,.15,1)
for j,c in [(7,.09),(16,.36),(9,.22),(10,.74)]:
 ao[refine(g[j,:,None]).ravel()>.5]=c
data=[P.astype('<f4'),ao.astype('<f4'),Q.astype('<u2'),skin.repeat(4).astype('u1')]
lens=[]
for delta in e[:63]:
 x=np.rint(refine(delta).ravel()*100000).astype('<i2')
 i=np.flatnonzero(x)
 data.extend([i.astype('<u4'),x[i]])
 lens.append(len(i))
with open('public/face.bin','wb') as out:
 for buf in data:buf.tofile(out)
json.dump([len(P),len(Q),lens],open('face.json','w'))

# Fit symmetric GNM identities to measurements in millimetres. Eliminate
# translation and overall scale before regularized least squares.
xyz=v*1000-[0,271,92]
B=d['vertex_identity_basis'][:113].astype(float)*1000
B=(B+B[:,d['mirror_indices']]*[-1,1,1])*.5
def at(x,y,z):
 i=np.argmin(((xyz-[x,y,z])**2).sum(1)+1e6*(g[4]==0))
 return B[:,i].copy()
eye=B[:,g[14]>0].mean(1)
top=at(0,89,22); bottom=at(0,-89,21)
scale=(top[:,1]-bottom[:,1])/178
B-=np.stack([scale*0,(top[:,1]+bottom[:,1])/2,eye[:,2]],1)[:,None,:]
B-=xyz[None,:,:]*scale[:,None,None]
eye=B[:,g[14]>0].mean(1)
# Features must match reference.js: outline, eyes, nose, lips, profile.
A=np.array([
 at(66,62,-15)[:,0],at(72,36,-30)[:,0],at(74,10,-41)[:,0],
 at(71,-22,-45)[:,0],at(65,-41,-34)[:,0],at(54,-63,-20)[:,0],at(32,-80,1)[:,0],
 eye[:,0],eye[:,1],at(45,32,14)[:,0]-at(17,32,13)[:,0],
 at(17,-12,34)[:,0],at(0,-18,41)[:,1],at(0,-5,55)[:,2],
 at(24,-39,26)[:,0],at(0,-39,42)[:,1],at(0,-71,36)[:,2],
 at(0,24,35)[:,2],at(40,4,25)[:,2],at(0,-32,43)[:,2],
 at(0,-31,42)[:,1]-at(0,-48,41)[:,1],
 at(31,37,20)[:,1]-at(31,26,20)[:,1],
 at(43,33,15)[:,1]-at(18,31,14)[:,1]
])
noise=np.array([2,1.7,1.1,1.4,1.4,1.35,1.3,.65,1,.95,.65,1,1.8,1,1.1,2.3,1.7,2,2,.95,.75,.85])
W=np.linalg.solve(A@A.T+np.diag(noise**2),A)
np.set_printoptions(precision=2)
print(A.std(1)*np.sqrt(113))
# Each channel contains a refined neutral mesh delta and eyeball translation.
with open('public/identity.bin','wb') as out:
 for plane,center in zip((W@B.reshape(113,-1)).reshape(-1,len(v),3),W@eye):
  np.r_[refine(plane).ravel(),center].astype('<f4').tofile(out)

# Transfer GNM displacements to the MediaPipe rest surface. Use paired
# anatomical anchors, then interpolate over nearby exterior skin vertices.
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree
mp=np.loadtxt('standard.txt')
anchors={10:(0,89,22),152:(0,-89,21),168:(0,32,32),6:(0,24,35),
 1:(0,-5,55),2:(0,-18,41),0:(0,-31,42),13:(0,-38,42),14:(0,-40,41),
 17:(0,-48,41),199:(0,-71,36),54:(-66,62,-15),162:(-72,36,-30),
 234:(-74,10,-41),132:(-71,-22,-45),58:(-65,-41,-34),136:(-54,-63,-20),
 149:(-32,-80,1),33:(-45,32,14),133:(-17,32,14),159:(-31,37,20),
 145:(-31,26,20),98:(-17,-12,34),61:(-24,-39,26),50:(-40,4,25),
 105:(-32,48,28),70:(-53,44,16)}
src=[];dst=[]
for i,target in anchors.items():
 for sign in ([1,-1] if target[0] else [1]):
  src.append(mp[i]*[sign,1,1])
  dst.append(np.array(target)*[sign,1,1])
est=RBFInterpolator(np.array(src),np.array(dst),smoothing=.07)(mp)
skin_ids=np.flatnonzero((g[4]>0)&(g[1]>0))
dist,near=cKDTree(xyz[skin_ids]).query(est,k=5)
weights=1/(.2+dist**2)
weights/=weights.sum(1,keepdims=True)
land=np.einsum('bikj,ik->ijb',B[:,skin_ids[near]],weights)
# Binary layout: landmark displacements, prior projection, per-mode
# quantization factors, signed 8-bit mesh displacements including eyes.
with open('public/dense.bin','wb') as out:
 land.astype('<f4').tofile(out)
 W.astype('<f4').tofile(out)
 rows=np.array([np.r_[refine(plane).ravel(),center] for plane,center in zip(B,eye)])
 scales=np.max(abs(rows),axis=1)/127
 scales.astype('<f4').tofile(out)
 np.rint(rows/scales[:,None]).astype('i1').tofile(out)
