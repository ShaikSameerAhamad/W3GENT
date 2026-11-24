"""Build reference-guided spherical texture maps from the user's approved W3GENT sphere reference.
Works entirely offline. Re-run only if you want to change/rebake the materials.
IMPORTANT: this reconstructs the visible hemisphere only; the opposite side is interpretative.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import map_coordinates, gaussian_filter, sobel

ROOT=Path(__file__).resolve().parent
SOURCE=ROOT/'reference/reference.png'
OUT=ROOT/'public/textures'
OUT.mkdir(exist_ok=True,parents=True)
img=np.array(Image.open(SOURCE).convert('RGB'),dtype=np.float32)/255.0
# Circle positions carefully measured from the reference image
cx,cy,r=592.5,486.0,441.6
back_cx,back_cy,back_r=1355.5,484.5,135.6
W,H=2048,1024
uv_x=(np.arange(W,dtype=np.float32)+0.5)/W
uv_y=(np.arange(H,dtype=np.float32)+0.5)/H
phi=uv_x[None,:]*np.pi*2
th=uv_y[:,None]*np.pi
# Three.js SphereGeometry convention: x=-cos(phi)*sin(theta), z=sin(phi)*sin(theta)
x=-np.cos(phi)*np.sin(th)
y=np.broadcast_to(np.cos(th),(H,W))
z=np.sin(phi)*np.sin(th)
x=np.broadcast_to(x,(H,W))

def fetch(cxx,cyy,rad,sx):
 px=np.clip(cxx+rad*sx,0,img.shape[1]-1)
 py=np.clip(cyy-rad*y,0,img.shape[0]-1)
 out=np.zeros((H,W,3),np.float32)
 for c in range(3):
  out[:,:,c]=map_coordinates(img[:,:,c],[py,px],order=1,mode='nearest')
 return out
front=fetch(cx,cy,r,x)
back=fetch(back_cx,back_cy,back_r,-x)
# Smooth equatorial side transitions, retaining 97%+ of the front visible picture.
s=np.clip((z+0.13)/0.26,0.0,1.0)
s=s*s*(3-2*s)
albedo=front*s[...,None]+back*(1.0-s[...,None])
# Small material compensation: avoid crushed blacks and pure-white clipping under real-time lights.
albedo=np.clip(albedo*0.93+0.013,0,1)
# RGBA? standard JPEG / WEBP is sRGB. Three will mark as SRGBColorSpace.
Image.fromarray((albedo*255).astype(np.uint8),'RGB').save(OUT/'marble_albedo.webp','WEBP',quality=91,method=6)
# Derive fine surface normals from texture's natural micro-veining: low amplitude, no giant ridges.
luma=albedo[...,0]*0.2126+albedo[...,1]*0.7152+albedo[...,2]*0.0722
micro=luma-gaussian_filter(luma,5)
# orange-to-black seam contributes slight carved relief
heat=np.maximum(0,albedo[...,0]-albedo[...,2])*0.18
height=0.75*micro+0.15*heat
height=gaussian_filter(height,0.65)
dx=sobel(height,axis=1,mode='wrap')/8
# v flips in UV so invert y for tangent-space normal
dy=sobel(height,axis=0,mode='nearest')/8
nx=np.clip(-dx*5.0,-0.35,0.35)
ny=np.clip(dy*5.0,-0.35,0.35)
nz=1/np.sqrt(1+nx*nx+ny*ny)
scale=np.sqrt(nx*nx+ny*ny+nz*nz)
normal=np.stack([(nx/scale+1)/2,(ny/scale+1)/2,(nz/scale+1)/2],axis=-1)
Image.fromarray((normal*255).astype(np.uint8),'RGB').save(OUT/'micro_normal.webp','WEBP',quality=85,method=6)
# Emission only in hot orange cracks, not the broad orange surface.
orange=np.clip(albedo[...,0]-1.25*albedo[...,2],0,1)*np.clip(1.15-albedo[...,1],0,1)
sharp=np.abs(sobel(orange,axis=0,mode='nearest'))+np.abs(sobel(orange,axis=1,mode='wrap'))
sharp=np.clip(sharp*2.4,0,1)
emit=(np.clip(orange*0.14+sharp*0.3,0,0.5)*255).astype(np.uint8)
emission=np.stack([emit,emit,emit],axis=-1)
Image.fromarray(emission,'RGB').save(OUT/'emission.webp','WEBP',quality=90,method=6)
# Tiny preview of the unwrapped texture for local QC (not a marketing image)
Image.fromarray((albedo*255).astype(np.uint8),'RGB').resize((1024,512)).save(ROOT/'texture-check.jpg',quality=78)
for p in sorted(OUT.iterdir()):print(p.name,round(p.stat().st_size/1024),'KB')
