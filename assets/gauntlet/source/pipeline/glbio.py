"""Minimal GLB reader/writer (numpy) used by the W3GENT gauntlet build."""
import json, struct, io
import numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def read_glb(path):
    b=open(path,'rb').read(); off=12; ch=[]
    while off<len(b):
        cl,ct=struct.unpack('<I4s',b[off:off+8]); ch.append(b[off+8:off+8+cl]); off+=8+cl
    j=json.loads(ch[0]); binb=ch[1] if len(ch)>1 else b''
    def acc(i):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]
        dt=np.dtype(CT[a['componentType']]); n=NC[a['type']]
        o=bv.get('byteOffset',0)+a.get('byteOffset',0); stride=bv.get('byteStride')
        if stride and stride!=dt.itemsize*n:
            raw=np.frombuffer(binb,np.uint8,a['count']*stride,o).reshape(a['count'],stride)
            arr=raw[:,:dt.itemsize*n].copy().view(dt).reshape(a['count'],n)
        else:
            arr=np.frombuffer(binb,dt,a['count']*n,o).reshape(a['count'],n).copy()
        if a.get('normalized'):
            arr=arr.astype(np.float32)/np.iinfo(dt).max
        return arr if n>1 else arr[:,0]
    def image(i):
        im=j['images'][i]; bv=j['bufferViews'][im['bufferView']]; o=bv.get('byteOffset',0)
        return binb[o:o+bv['byteLength']], im.get('mimeType')
    return j,acc,image

class GLBWriter:
    def __init__(self):
        self.j={'asset':{'version':'2.0','generator':'W3GENT gauntlet build (python)'},'buffers':[],'bufferViews':[],'accessors':[],
                'nodes':[],'meshes':[],'materials':[],'textures':[],'images':[],'samplers':[],'scenes':[],'scene':0,'skins':[],'animations':[]}
        self.bin=bytearray()
    def _bv(self,data,target=None):
        while len(self.bin)%4: self.bin.append(0)
        o=len(self.bin); self.bin+=data
        bv={'buffer':0,'byteOffset':o,'byteLength':len(data)}
        if target: bv['target']=target
        self.j['bufferViews'].append(bv); return len(self.j['bufferViews'])-1
    def accessor(self,arr,target=None,minmax=False,normalized=False):
        arr=np.ascontiguousarray(arr)
        ct={np.dtype(np.float32):5126,np.dtype(np.uint32):5125,np.dtype(np.uint16):5123,np.dtype(np.uint8):5121,np.dtype(np.int16):5122}[arr.dtype]
        n=1 if arr.ndim==1 else arr.shape[1]
        typ={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4',16:'MAT4'}[n]
        a={'bufferView':self._bv(arr.tobytes(),target),'componentType':ct,'count':int(arr.shape[0]),'type':typ}
        if normalized: a['normalized']=True
        if minmax:
            a['min']=np.atleast_1d(arr.min(0)).astype(float).tolist(); a['max']=np.atleast_1d(arr.max(0)).astype(float).tolist()
        self.j['accessors'].append(a); return len(self.j['accessors'])-1
    def image(self,data,mime):
        self.j['images'].append({'bufferView':self._bv(data),'mimeType':mime}); return len(self.j['images'])-1
    def texture(self,img,sampler=0,webp=False):
        if not self.j['samplers']: self.j['samplers'].append({'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497})
        t={'sampler':sampler}
        if webp:
            t['extensions']={'EXT_texture_webp':{'source':img}}
            self.j.setdefault('extensionsUsed',[]); 
            if 'EXT_texture_webp' not in self.j['extensionsUsed']: self.j['extensionsUsed'].append('EXT_texture_webp')
        else: t['source']=img
        self.j['textures'].append(t); return len(self.j['textures'])-1
    def add(self,key,obj):
        self.j[key].append(obj); return len(self.j[key])-1
    def save(self,path):
        j={k:v for k,v in self.j.items() if v!=[] or k in('asset',)}
        while len(self.bin)%4: self.bin.append(0)
        j['buffers']=[{'byteLength':len(self.bin)}]
        js=json.dumps(j,separators=(',',':')).encode()
        while len(js)%4: js+=b' '
        out=struct.pack('<4sII',b'glTF',2,12+8+len(js)+8+len(self.bin))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(self.bin),b'BIN\x00')+bytes(self.bin)
        open(path,'wb').write(out)
