"""Build the GNM Head v4 attachment. Run from project root with numpy and scipy."""
import numpy as np,json
from scipy.spatial import cKDTree
d=np.load('weights/gnm_head.npz')
v=d['template_vertex_positions']*1000-[0,271,92]
q=d['quads'];g=d['vertex_groups']
mask=(g[[4,7,9,10,16]].max(0)>0)[q].all(1)
pc=d['vertex_identity_basis'][:10]*1000
def mesh(f):
 ids,F=np.unique(f,return_inverse=True);F=F.reshape(-1,4)
 E,I=np.unique(np.sort(np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2),axis=1),axis=0,return_inverse=True)
 J=I.reshape(-1,4)+len(ids);K=np.arange(len(F))+len(ids)+len(E)
 Q=np.stack([F,J,np.broadcast_to(K[:,None],F.shape),np.roll(J,1,1)],-1).reshape(-1,4)
 def split(p):
  a=p[ids];return np.concatenate([a,a[E].mean(1),a[F].mean(1)])
 keys=[(i,i) for i in ids]+list(map(tuple,ids[E]))
 return Q,split,keys
Q,A,ak=mesh(q[mask])
S,B,bk=mesh(q[(g[0,q]>0).all(1)&~mask])
M=dict(zip(ak,range(len(ak))))
pairs=np.array([(i,M[k]) for i,k in enumerate(bk) if k in M])
P=B(v);T=A(v)
assert len(T)==32891
# project the exact shared boundary and diffuse displacement into the scalp
dist,near=cKDTree(P[pairs[:,0]]).query(P,k=6)
w=np.exp(-dist[:,0:1]/23)/(dist+.001)**2
w=w/(1/(dist+.001)**2).sum(1,keepdims=True)
w[dist[:,0]==0]=[1,0,0,0,0,0]
neck=d['skinning_weights'][0,:,None]
tongue,U,_=mesh(q[(g[8,q]>0).all(1)])
teeth=A(g[10,:,None]).ravel()>.5
data=[]
def add(a,dtype='f4'):data.append(np.asarray(a,dtype=dtype))
add(P);add(S,'u2');add(A(neck));add(B(neck))
add(pairs[near,1],'u2');add(w);add(dist[:,0]);add(teeth,'u1')
add(U(v));add(tongue,'u2')
for b in d['expression_basis'][350:355]:add(U(b)*1000)
for i,b in enumerate(pc):
 add(np.rint(np.concatenate([A(b),B(b),U(b)])*100),'i2')
 add(d['joint_identity_basis'][i]*1000)
add(d['template_joint_positions']*1000-[0,271,92])
# Only the scalp perimeter should fade. The tongue-side lip and nasal
# seams are separate connected components, even though all share vertices.
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
graph=coo_matrix((np.ones(S.size),(S.ravel(),np.roll(S,1,1).ravel())),shape=(len(P),len(P)))
_,components=connected_components(graph,directed=False)
scalp=components==components[P[:,1].argmax()]
outer=pairs[scalp[pairs[:,0]],1]
assert len(outer)>0 and T[outer,2].max()<30
add(cKDTree(T[outer]).query(T)[0])
add(scalp,'u1')
with open('public/head.bin','wb') as out:
 for a in data:a.tofile(out)
json.dump([len(P),len(S),len(U(v)),len(tongue)],open('head.json','w'))
print(len(P),len(S),len(pairs),len(U(v)),len(tongue),P.min(0),P.max(0))
