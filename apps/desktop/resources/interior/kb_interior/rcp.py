"""Editable reflected ceiling layers. Geometry stays in the source DXF coordinate system.

Only new geometry and trace lines are written. Original entities are never copied or modified.
"""
from math import cos, sin, radians
LAYER_COLORS = {
    '0':7, 'A-WALL':8, 'A-DOOR':4, 'A-WINDOW':5, 'FLOOR':9, 'RCP-SOFFIT':8,
    'RCP-DOWNLIGHT':2, 'RCP-SURFACE':2, 'RCP-PENDANT':30, 'RCP-VENT':5,
    'RCP-COVE':40, 'RCP-HEATER':3, 'RCP-ID':7, 'RCP-TABLE':9, 'RCP-RESERVED':1
}
def drawing(cad,design):
    scale=cad['scale']
    ox,oy=cad['origin']
    units={.001:4,.01:5,1.:6,.0254:1,.3048:2,1000.:7}[scale]
    data=[]
    def tag(i,v):
        if isinstance(v,float):
            v=f'{v:.10f}'.rstrip('0').rstrip('.')
        data.extend((str(i),str(v)))
    def point(x,y,code=10):
        tag(code,(ox+x)/scale)
        tag(code+10,(oy+y)/scale)
        tag(code+20,0)
    def section(key):
        tag(0,'SECTION');tag(2,key)
    def close():
        tag(0,'ENDSEC')
    section('HEADER')
    tag(9,'$ACADVER');tag(1,'AC1009')
    tag(9,'$INSUNITS');tag(70,units)
    tag(9,'$EXTMIN');point(min(p[0] for p in cad['floor']),min(p[1] for p in cad['floor']))
    tag(9,'$EXTMAX');point(max(p[0] for p in cad['floor']),max(p[1] for p in cad['floor']))
    tag(9,'$LUNITS');tag(70,2)
    tag(9,'$LUPREC');tag(70,5)
    close()
    section('TABLES')
    tag(0,'TABLE');tag(2,'LTYPE');tag(70,1)
    tag(0,'LTYPE');tag(2,'CONTINUOUS');tag(70,0);tag(3,'Solid line');tag(72,65);tag(73,0);tag(40,0)
    tag(0,'ENDTAB')
    tag(0,'TABLE');tag(2,'LAYER');tag(70,len(LAYER_COLORS))
    for key,color in LAYER_COLORS.items():
        tag(0,'LAYER');tag(2,key);tag(70,0);tag(62,color);tag(6,'CONTINUOUS')
    tag(0,'ENDTAB')
    close()
    section('BLOCKS');close()
    section('ENTITIES')
    def entity(t,layer):
        tag(0,t);tag(8,layer)
    def line(k,a,b):
        entity('LINE',k);point(*a);point(*b,code=11)
    def poly(k,pts):
        entity('POLYLINE',k);tag(66,1);tag(10,0);tag(20,0);tag(30,0);tag(70,1)
        for p in pts:
            entity('VERTEX',k);point(*p)
        entity('SEQEND',k)
    def rect(k,b,margin=0.):
        x,y,u,v=b
        poly(k,[(x-margin,y-margin),(u+margin,y-margin),(u+margin,v+margin),(x-margin,v+margin)])
    def rotated(k,x,y,l,w,angle):
        c,s=cos(radians(angle)),sin(radians(angle))
        poly(k,[(x+c*u-s*v,y+s*u+c*v) for u,v in ((-l/2,-w/2),(l/2,-w/2),(l/2,w/2),(-l/2,w/2))])
    def mark(k,t,x,y,radii):
        for r in radii:
            entity('CIRCLE',k);point(x,y);tag(40,r/scale)
        line(k,(x-.052,y),(x+.052,y))
        line(k,(x,y-.052),(x,y+.052))
        entity('TEXT','RCP-ID')
        point(x+.049,y+.068);tag(40,.062/scale);tag(1,t)
    poly('FLOOR',cad['floor'])
    for w in cad['walls']:
        line('A-WALL',w['a'],w['b'])
        x,y=w['a'];u,v=w['b']
        def on(t):return (x+(u-x)*t/w['length'],y+(v-y)*t/w['length'])
        for o in w['openings']:
            line('A-'+o['kind'].upper(),on(o['start']),on(o['end']))
    c=design['ceiling']
    n=0
    for area in c.get('keepouts',[]):
        rect('RCP-RESERVED',area)
    for zone in c['zones']:
        rect('RCP-SOFFIT',zone['bounds'])
        if zone.get('tray'):
            rect('RCP-SOFFIT',zone['tray'])
            rect('RCP-COVE',zone['tray'],.069)
        for x,y,l,a in zone.get('vents',[]):
            rotated('RCP-VENT',x,y,l+.014,.106,a)
        for x,y,a in zone.get('service',[]):
            rotated('RCP-HEATER',x,y,.604,.304,a)
        for x,y in zone.get('spots',[]):
            n+=1
            mark('RCP-DOWNLIGHT',f'D{n:02d}',x,y,[.036])
    for i,(x,y) in enumerate(c.get('surface',[]),1):
        mark('RCP-SURFACE',f'S{i:02d}',x,y,[.047])
    for i,p in enumerate(c['pendants'],1):
        mark('RCP-PENDANT',f'P{i:02d}',p['x'],p['y'],[.074,.305])
    for k,x,y,a in design['furniture']:
        if k=='dining':
            rotated('RCP-TABLE',x,y,1.556,.84,a)
    close()
    tag(0,'EOF')
    return '\n'.join(data)+'\n'
