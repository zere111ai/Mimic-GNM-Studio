"""Neutral GNM HEAD with a portable glTF skin and OpenXR-derived expression deltas."""
from pathlib import Path
import json
import struct
import numpy as np


def geometry(identity):
    with np.load(identity['model'], allow_pickle=False) as d:
        coeff = identity['coeff']
        def rest(part):
            return d['template_'+part+'_positions'] + np.tensordot(
                coeff, d[part+'_identity_basis'], axes=1)
        xyz, joints = rest('vertex'), rest('joint')
        triangles = d['triangles'].astype(np.int32)
        groups = dict(zip(d['vertex_group_names'], d['vertex_groups'] > .5))
        weights = d['skinning_weights'].T
        uv = d['triangle_uvs'].reshape(-1, 2)
    if not np.isfinite(xyz).all():
        raise ValueError('Non-finite GNM vertices')
    # Center the head for generic viewers. GNM is in meters, +Y up.
    center = (xyz.max(0)+xyz.min(0))*.5
    xyz -= center
    joints -= center
    return xyz, joints, triangles, weights, groups, uv


def targets(xyz, joints, groups, triangles):
    with np.load(Path(__file__).with_name('openxr.npz')) as data:
        if not np.array_equal(triangles, data['triangles']):
            raise ValueError('Expected Google GNM v4 HEAD topology')
        names, basis = data['names'], data['deltas'].astype('f')/500000.
    for name in sorted(set(names)-{'-'}):
        delta = basis[names == name].sum(0)
        if name.startswith('eyeLook'):
            left = name.endswith('Left')
            ids = groups['left_eye' if left else 'right_eye']
            pivot = joints[2 if left else 3]
            axis = 0 if ('Up' in name or 'Down' in name) else 1
            angle = (1 if 'Down' in name else -1)*.35 if not axis else (.42 if left == ('Out' in name) else -.42)
            u = np.eye(3, dtype='f')[axis]
            cross = np.cross(u, xyz[ids]-pivot)
            delta[ids] = np.sin(angle)*cross + (1-np.cos(angle))*np.cross(u, cross)
        yield str(name), delta


def normals(pts, tri):
    a, b, c = pts[tri].transpose(1,0,2)
    out = np.zeros_like(pts)
    n = np.cross(b-a, c-a)
    for col in tri.T:
        np.add.at(out, col, n)
    return out/np.maximum(1e-12, np.linalg.norm(out, axis=1, keepdims=True))


def encode(identity, style='Azure', rigged=True):
    xyz, joints, tri, weights, groups, uv = geometry(identity)
    # Preserve UV seams while smoothing normals on the original vertex domain.
    split, reverse = np.unique(np.column_stack([tri.ravel(), uv]), axis=0, return_inverse=True)
    ids = split[:,0].astype(int)
    uv = split[:,1:].copy()
    uv[:,1] = 1-uv[:,1]
    data = bytearray()
    views, accessors = [], []

    def add(arr, kind='VEC3', dtype='<f4', bounds=False):
        a = np.ascontiguousarray(arr, dtype=dtype)
        data.extend(bytes(-len(data)%4))
        views.append(dict(buffer=0, byteOffset=len(data), byteLength=a.nbytes))
        if kind!="MAT4": views[-1]["target"] = 34963 if kind=="SCALAR" else 34962
        data.extend(a.tobytes())
        entry = dict(bufferView=len(views)-1, componentType={'<f4':5126,'<u2':5123}[dtype],
                     type=kind, count=len(a))
        if bounds:
            entry.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        accessors.append(entry)
        return len(accessors)-1

    rgb = np.full_like(xyz, [.095,.49,.88] if style=='Azure' else [.55,.57,.60])
    for key, color in [('mouth_sock',[.12,.03,.04]),('gums',[.4,.13,.15]),
                       ('tongue',[.62,.21,.22]),('teeth',[.9,.87,.78]),
                       ('eyes',[.86,.91,.95]),('irises',[.025,.12,.20]),('pupils',[.004,.006,.015])]:
        rgb[groups[key]] = color
    # Bake iris and pupil onto the outer cornea for opaque real-time viewers.
    for k, pivot in zip(['left_eye','right_eye'],joints[2:]):
        points = xyz-pivot
        radius = np.linalg.norm(points[:,:2],axis=1)
        eye = groups[k] & groups['eye_exteriors'] & (points[:,2]>0)
        rgb[eye & (radius<.0063)] = [.011,.025,.046]
        rgb[eye & (radius<.0054)] = [.025,.14,.23]
        rgb[eye & (radius<.0028)] = [.002,.005,.008]
    n = normals(xyz, tri)
    attrs = dict(POSITION=add(xyz[ids],bounds=True), NORMAL=add(n[ids]),
                 COLOR_0=add(rgb[ids]), TEXCOORD_0=add(uv,'VEC2'))
    primitive = dict(attributes=attrs,indices=add(reverse.ravel(),'SCALAR','<u2'),material=0)
    mesh = dict(name='Mimic GNM v4',primitives=[primitive])
    nodes = [dict(name='Mimic',mesh=0)]
    doc = dict(asset=dict(version='2.0',generator='Mimic Studio GNM 1.0'),
        scenes=[dict(nodes=[0])],scene=0,nodes=nodes,meshes=[mesh],bufferViews=views,
        accessors=accessors,materials=[dict(name=style,doubleSided=True,
        pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.64))])
    if rigged:
        attrs.update(JOINTS_0=add(np.where(weights[ids]>0,np.arange(4),0),'VEC4','<u2'),
                     WEIGHTS_0=add(weights[ids],'VEC4'))
        inv = np.tile(np.eye(4),(4,1,1))
        inv[:,3,:3] = -joints
        nodes[0]['skin'] = 0
        doc['scenes'][0]['nodes'].append(1)
        doc['skins'] = [dict(joints=[1,2,3,4],skeleton=1,inverseBindMatrices=add(inv,'MAT4'))]
        for i, name in enumerate(['Neck','Head','LeftEye','RightEye']):
            offset = joints[i] if i==0 else joints[i]-joints[0 if i==1 else 1]
            nodes.append(dict(name=name,translation=offset.tolist()))
        nodes[1]['children'] = [2]
        nodes[2]['children'] = [3,4]
        names = []
        primitive['targets'] = []
        for name, delta in targets(xyz,joints,groups,tri):
            names.append(name)
            primitive['targets'].append(dict(POSITION=add(delta[ids],bounds=True),
                NORMAL=add((normals(xyz+delta,tri)-n)[ids])))
        mesh.update(weights=[0.]*len(names),extras=dict(targetNames=names))
    data.extend(bytes(-len(data)%4))
    doc['buffers'] = [dict(byteLength=len(data))]
    header = json.dumps(doc,allow_nan=False,separators=(',',':')).encode()
    header += b' '*(-len(header)%4)
    return struct.pack('<4sIIII',b'glTF',2,28+len(header)+len(data),len(header),0x4e4f534a)+header+struct.pack('<II',len(data),0x004e4942)+data
