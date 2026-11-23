"""Extract the embedded textures (albedo, ORM) and the UV coverage mask of the original gauntlet."""
import json, struct, sys, os
from PIL import Image
import io
p,out=sys.argv[1],sys.argv[2]
b=open(p,'rb').read()
off=12; chunks=[]
while off<len(b):
    cl,ct=struct.unpack('<I4s',b[off:off+8]); chunks.append(b[off+8:off+8+cl]); off+=8+cl
j=json.loads(chunks[0]); bin_=chunks[1]
for i,im in enumerate(j['images']):
    bv=j['bufferViews'][im['bufferView']]
    data=bin_[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']]
    img=Image.open(io.BytesIO(data)); print(i,img.size,img.mode)
    img.save(f'{out}/tex{i}.png')
from PIL import ImageDraw
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glbio import read_glb
jj, acc, _ = read_glb(p); pr = jj['meshes'][0]['primitives'][0]
UV = acc(pr['attributes']['TEXCOORD_0']); I = acc(pr['indices']).reshape(-1, 3)
N = 2048; m = Image.new('L', (N, N), 0); d = ImageDraw.Draw(m)
for t in UV[I] * N: d.polygon([tuple(t[0]), tuple(t[1]), tuple(t[2])], fill=255)
m.save(f'{out}/coverage.png'); print('coverage saved')
