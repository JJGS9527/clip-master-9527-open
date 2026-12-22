"""One isolated renderer. Input consists of validated numeric shapes, never Python snippets."""
import sys, json, math, io, base64
out=sys.stdout.buffer
sys.stdout=sys.stderr
from PIL import Image, ImageDraw, ImageColor

def png(image):
    buf=io.BytesIO()
    image.save(buf,'PNG',compress_level=1)
    return buf.getvalue()

def pil_frame(ops,scene,f,n):
    k=2 if n<=1280 else 1
    size=n*k
    image=Image.new('RGBA',(size,size),(0,0,0,0))
    g=ImageDraw.Draw(image)
    for obj in ops:
        pts=[(round(x*size),round(y*size)) for x,y in obj['p']]
        x,y=pts[0]
        r=max(1,round(obj['r']*size))
        c=ImageColor.getrgb(obj['c'])+(int(255*obj['a']),)
        kind=obj['type']
        if kind=='disc':g.ellipse((x-r,y-r,x+r,y+r),fill=c)
        elif kind=='box':g.rectangle((x-r,y-r,x+r,y+r),fill=c)
        elif kind=='polygon':g.polygon(pts,fill=c)
        else:g.line(pts,fill=c,width=r,joint='curve')
    if k!=1:image=image.resize((n,n),Image.Resampling.LANCZOS)
    return png(image)

def skia_frame(ops,scene,f,n):
    s=skia.Surface(n,n)
    c=s.getCanvas()
    c.clear(skia.ColorTRANSPARENT)
    for item in ops:
        pen=skia.Paint(AntiAlias=True,Color=skia.Color(*ImageColor.getrgb(item['c']),round(255*item['a'])))
        pts=[(x*n,y*n) for x,y in item['p']]
        x,y=pts[0];r=item['r']*n
        if item['type']=='disc':c.drawCircle(x,y,r,pen)
        elif item['type']=='box':c.drawRect(skia.Rect.MakeXYWH(x-r,y-r,2*r,2*r),pen)
        else:
            path=skia.Path();path.moveTo(x,y)
            for a,b in pts[1:]:path.lineTo(a,b)
            if item['type']=='line':
                pen.setStyle(skia.Paint.kStroke_Style);pen.setStrokeWidth(r)
                pen.setStrokeCap(skia.Paint.kRound_Cap);pen.setStrokeJoin(skia.Paint.kRound_Join)
            else:path.close()
            c.drawPath(path,pen)
    return bytes(s.makeImageSnapshot().encodeToData())

def manim_frame(ops,scene,f,n):
    cam.reset()
    mobs=[]
    for obj in ops:
        pts=[np.array([x*8-4,4-y*8,0.]) for x,y in obj['p']]
        r=obj['r']*8
        kind=obj['type']
        if kind=='disc':m=mn.Circle(radius=r).move_to(pts[0])
        elif kind=='box':m=mn.Square(side_length=2*r).move_to(pts[0])
        else:
            m=mn.VMobject().set_points_as_corners(pts+([] if kind=='line' else pts[:1]))
        if kind=='line':m.set_stroke(color=obj['c'],width=max(.1,r/.01),opacity=obj['a']).set_fill(opacity=0)
        else:m.set_fill(obj['c'],opacity=obj['a']).set_stroke(width=0)
        mobs.append(m)
    cam.capture_mobjects(mobs)
    return png(Image.fromarray(cam.pixel_array))

scene=json.loads(sys.stdin.readline())
n=min(scene['width'],scene['height'])
kind=scene['engine']
if kind=='skia':
    import skia
    render=skia_frame
elif kind=='manim':
    import numpy as np, manim as mn
    cam=mn.Camera(pixel_width=n,pixel_height=n,frame_width=8,frame_height=8,background_opacity=0)
    render=manim_frame
elif kind=='python':render=pil_frame
else:raise ValueError('engine')
out.write(b'OK\n');out.flush()
for data in sys.stdin:
    req=json.loads(data)
    if not 0 <= req['frame'] < scene['frames'] or len(req['shapes']) > 1500:
        raise ValueError('frame range')
    for shape in req['shapes']:
        pts=shape['p']
        minimum={'line':2,'polygon':3,'disc':1,'box':1}[shape['type']]
        if (not minimum <= len(pts) <= 512 or not 0 <= shape['r'] <= 2
                or not 0 <= shape['a'] <= 1 or len(shape['c']) != 7 or not shape['c'].startswith('#')
                or any(not (-4 <= x <= 4 and -4 <= y <= 4) for x,y in pts)):
            raise ValueError('invalid primitive')
    buf=render(req['shapes'],scene,req['frame'],n)
    out.write(base64.b64encode(buf)+b'\n');out.flush()
