"""Export the same real spherical geometry and marble color map as a portable glTF binary."""
from pathlib import Path
import numpy as np
from PIL import Image
import trimesh
from trimesh.visual.texture import TextureVisuals
from trimesh.visual.material import PBRMaterial
p=Path(__file__).resolve().parent
nlong,nlat=192,96
vs=[];uv=[]
for i in range(nlat+1):
 theta=np.pi*i/nlat
 for j in range(nlong+1):
  phi=2*np.pi*j/nlong
  vs.append([-np.cos(phi)*np.sin(theta)*1.32,
              np.cos(theta)*1.32,
              np.sin(phi)*np.sin(theta)*1.32])
  # Trimesh glTF export handles texture UV conventions internally.
  uv.append([j/nlong,1-i/nlat])
faces=[]
for i in range(nlat):
 for j in range(nlong):
  a=i*(nlong+1)+j; b=(i+1)*(nlong+1)+j
  faces.append([a,b,b+1]);faces.append([a,b+1,a+1])
mat=PBRMaterial(
 name='W3GENT_Oryx_Marble_BlackWhiteMoltenOrange',
 baseColorTexture=Image.open(p/'public/textures/marble_albedo.webp').convert('RGB'),
 normalTexture=Image.open(p/'public/textures/micro_normal.webp').convert('RGB'),
 emissiveTexture=Image.open(p/'public/textures/emission.webp').convert('RGB'),
 emissiveFactor=[0.6,0.18,0.03],
 baseColorFactor=[1.0,1.0,1.0,1.0],
 metallicFactor=0.04,
 roughnessFactor=0.17,
)
mesh=trimesh.Trimesh(vertices=np.array(vs),faces=np.array(faces),process=False,visual=TextureVisuals(uv=np.array(uv),material=mat))
mesh.metadata={'object':'W3GENT marble sphere','version':'0.4','rotationSeconds':84}
out=p/'W3GENT_Marble_Globe_3D.glb'
mesh.export(out)
print('vertices',len(mesh.vertices),'faces',len(mesh.faces),'watertight',mesh.is_watertight)
print('glb',out.stat().st_size,'bytes')
reloaded=trimesh.load(out,force='scene')
print('GLB validation meshes:',len(reloaded.geometry))
