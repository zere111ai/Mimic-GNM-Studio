from scipy.interpolate import RBFInterpolator
from scipy.spatial import Delaunay
import numpy as np,json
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
xy=est[:,:2]
json.dump(dict(points=xy.round(2).tolist(),triangles=Delaunay(xy).simplices.tolist()),open('atlas.json','w'))
