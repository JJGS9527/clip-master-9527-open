"""Vector ceiling plan and fixture schedule from the exact preflight geometry. No third-party runtime."""
from html import escape
from pathlib import Path
import csv
import io
import math

def mm(v):
    return round(1000*v)

def rows(design):
    c=design['ceiling']
    z=mm(c['soffit'])
    index=0
    for zone_id,zone in enumerate(c['zones'],1):
        for x,y in zone.get('spots',[]):
            index+=1
            yield (f'D{index:02d}','嵌入筒灯',zone_id,mm(x),mm(y),z,'开孔直径 72','fixturePower')
        for x,y,l,a in zone.get('vents',[]):
            yield ('V','线性风口',zone_id,mm(x),mm(y),z,f'长 {mm(l)}，朝向 {a}°','设备')
        for x,y,a in zone.get('service',[]):
            yield ('F','暖风照明一体机',zone_id,mm(x),mm(y),z,'面框 604 × 304','fixturePower')
        if zone.get('tray'):
            a,b,u,v=zone['tray']
            for side,(x,y,x1,y1) in enumerate(((a,b,u,b),(u,b,u,v),(u,v,a,v),(a,v,a,b)),1):
                yield (f'C{zone_id}-{side}','灯槽内口',zone_id,mm(x),mm(y),z,
                       f'至 ({mm(x1)}, {mm(y1)})，长 {mm(math.hypot(x-x1,y-y1))}','covePower')
    for i,(x,y) in enumerate(c.get('surface',[]),1):
        yield (f'S{i:02d}','明装筒灯','',mm(x),mm(y),mm(c['slab']-.085),'灯体直径 94，高 85','fixturePower')
    for i,p in enumerate(c['pendants'],1):
        yield (f'P{i:02d}','餐吊灯',next((j for j,zone in enumerate(c['zones'],1) if
                zone['bounds'][0]<=p['x']<=zone['bounds'][2] and zone['bounds'][1]<=p['y']<=zone['bounds'][3]),''),
               mm(p['x']),mm(p['y']),mm(p['bottom']),f"下沿距桌面 {mm(p['aboveTable'])}",'pendantPower')

def schedule(design):
    stream=io.StringIO()
    writer=csv.writer(stream)
    writer.writerow(['代号','类别','分区','相对 X / mm','相对 Y / mm','完成面标高 / mm','几何备注 / mm','控制组'])
    writer.writerows(rows(design))
    return stream.getvalue()

def plan_svg(cad,design,plan):
    c=design['ceiling']
    counts=c['counts']
    w,h=cad['size']
    # Each paper millimetre is represented by five SVG units, preserving the printed scale on A3.
    denom=next((v for v in (20,25,30,40,50,60,75,100,150,200,300,500,1000) if 5000*w/v<1140 and 5000*h/v<785),1000)
    scale=5000/denom
    cx,cy=723,665
    px=lambda a:cx+scale*(a-w/2)
    py=lambda a:cy-scale*(a-h/2)
    def pt(x,y):return px(x),py(y)
    raw=['<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 2100 1485">',
         '<rect width="2100" height="1485" fill="#fcfbf7"/>',
         '<g font-family="Microsoft YaHei, Noto Sans CJK SC, sans-serif">']
    ink='#243530'; muted='#52655e';fine='#b4bfb7';copper='#9f502b'; brass='#b86a39';light='#f2e7da'
    def line(a,b,color=ink,width=1.6,dash=''):
        x,y=a;u,v=b
        d=f' stroke-dasharray="{dash}"' if dash else ''
        raw.append(f'<path d="M{x:.2f} {y:.2f}L{u:.2f} {v:.2f}" fill="none" stroke="{color}" stroke-width="{width}"{d}/>')
    def rect(x,y,u,v,fill,border='none',stroke=1.6,r=0,attr=''):
        raw.append(f'<rect x="{x:.2f}" y="{y:.2f}" width="{u-x:.2f}" height="{v-y:.2f}" fill="{fill}" rx="{r}" stroke="{border}" stroke-width="{stroke}" {attr}/>')
    def dot(x,y,r,fill='none',edge=ink,stroke=2.):
        raw.append(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{r}" fill="{fill}" stroke="{edge}" stroke-width="{stroke}"/>')
    def text(x,y,txt,size=24,color=ink,weight=400,anchor='start',rotation=0):
        raw.append(f'<text x="{x:.2f}" y="{y:.2f}" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}" fill="{color}" transform="rotate({rotation} {x} {y})">{escape(str(txt))}</text>')
    def spot(x,y):
        dot(x,y,8,'#fcfbf7',copper,2.4)
        dot(x,y,3.2,copper,'none')
    def pendant(x,y):
        dot(x,y,22,light,copper,2.5)
        dot(x,y,9,'none',copper,1.7)
        line((x-28,y),(x+28,y),copper,1.6)
        line((x,y-28),(x,y+28),copper,1.6)
    text(88,103,'天花与照明平面',56,ink,700)
    text(88,154,'室内设计    /    吊顶、灯位与设备定位',26,muted)
    text(2004,87,f'A3    /    1∶{denom}',32,ink,600,'end')
    text(2004,134,'单位  mm     ·     完成地面为 ±0.000',22,muted,400,'end')
    line((88,185),(2012,185),ink,2.5)
    # Soft hatching denotes the suspended portion only.
    for z in c['zones']:
        a,b,u,v=z['bounds']
        rect(px(a),py(v),px(u),py(b),'#eaece7')
        if z.get('tray'):
            a,b,u,v=z['tray']
            rect(px(a),py(v),px(u),py(b),'#fcfbf7',ink,1.8)
            rect(px(a-.069),py(v+.069),px(u+.069),py(b-.069),'none',brass,3.,0,'stroke-dasharray="12 4"')
            text(px(u)-15,py(b)-15,f"+{mm(c['slab'])}",19,muted,500,'end')
    for a,b,u,v in c.get('keepouts',[]):
        rect(px(a),py(v),px(u),py(b),'none','#ae493e',2.,0,'stroke-dasharray="9 3"')
        line(pt(a,b),pt(u,v),'#ae493e',1.3)
        line(pt(a,v),pt(u,b),'#ae493e',1.3)
    if c.get('keepouts'):
        text(88,228,'红色虚线框为设备与检修预留区',20,'#ae493e',500)
    for wall in cad['walls']:
        x,y=wall['a'];u,v=wall['b'];t=wall['thickness'];l=wall['length']
        dx,dy=(u-x)/l,(v-y)/l
        def p(s,d=0):
            return pt(x+dx*s-dy*d,y+dy*s+dx*d)
        prior=0.
        for cut in wall['openings']+[dict(kind='stop',start=l,end=l)]:
            a,b=cut['start'],cut['end']
            if a>prior:
                edge=abs(dy)<1e-6 and (abs(y)<.001 or abs(y-h)<.001)
                line(p(prior-t/2 if edge and prior==0 else prior),p(a+t/2 if edge and a==l else a),ink,t*scale)
            if cut['kind']=='window':
                for k in (-.4,0,.4):
                    line(p(a,t*k),p(b,t*k),muted,1.8)
            elif cut['kind']=='door':
                line(p(a),p(b),fine,1.8,'7 5')
            prior=b
    for i,(n,x,y,az) in enumerate(design['furniture']):
        if n=='dining':
            X,Y=pt(x,y)
            a,b=(1.556,.84) if az%180==0 else (.84,1.556)
            rect(X-a*scale/2,Y-b*scale/2,X+a*scale/2,Y+b*scale/2,'none','#9d9a91',1.8,14,'stroke-dasharray="7 6"')
    for ident,typ,zone,x,y,z,note,channel in rows(design):
        X,Y=pt(x/1000,y/1000)
        if ident.startswith('D'):
            spot(X,Y)
            if counts['spots']<=36 and denom<=60:
                # Labels face the interior of the respective room.
                a,b,u,v=c['zones'][zone-1]['bounds']
                side=1 if x/1000<(a+u)/2 else -1
                lip=c['zones'][zone-1].get('tray')
                if lip and lip[1]<y/1000<lip[3]:
                    text(X,Y+27,ident,15,copper,600,'middle')
                else:
                    text(X+side*15,Y+6,ident,16,copper,600,'start' if side==1 else 'end')
        if ident.startswith('S'):
            spot(X,Y)
            dot(X,Y,11,'none',copper,1.2)
        if ident.startswith('P'):
            pendant(X,Y)
        if ident=='F':
            deg=next(a for u,v,a in c['zones'][zone-1]['service'] if mm(u)==x and mm(v)==y)
            raw.append(f'<g transform="rotate({-deg} {X} {Y})">')
            rect(X-.302*scale,Y-.152*scale,X+.302*scale,Y+.152*scale,'#fcfbf7',muted,2.)
            for i in range(5):
                line((X-.268*scale,Y+(i-2)*.05*scale),(X-.132*scale,Y+(i-2)*.05*scale),muted,1.6)
            rect(X-.062*scale,Y-.119*scale,X+.264*scale,Y+.119*scale,light,brass)
            raw.append('</g>')
        if ident=='V':
            _,_,length,deg=next(v for v in c['zones'][zone-1]['vents'] if mm(v[0])==x and mm(v[1])==y)
            raw.append(f'<g transform="rotate({-deg} {X} {Y})">')
            rect(X-.5*length*scale,Y-.05*scale,X+.5*length*scale,Y+.05*scale,'#fcfbf7',muted)
            for i in (-1,1):
                line((X-.496*length*scale,Y+i*.016*scale),(X+.496*length*scale,Y+i*.016*scale),muted,1.4)
            raw.append('</g>')
    # Axis dimensions, never substituted for usable area.
    x0,y0=pt(0,0); x1,y1=pt(w,h)
    for x in (x0,x1):
        line((x,y1-20),(x,y1-68),muted,1.2)
        line((x-7,y1-45),(x+7,y1-59),ink,2.6)
    line((x0,y1-52),(x1,y1-52),muted,1.4)
    rect(cx-65,y1-75,cx+65,y1-32,'#fcfbf7')
    text(cx,y1-43,mm(w),27,ink,600,'middle')
    for y in (y0,y1):
        line((x0-18,y),(x0-80,y),muted,1.2)
        line((x0-69,y+7),(x0-55,y-7),ink,2.6)
    line((x0-62,y1),(x0-62,y0),muted,1.4)
    rect(x0-82,cy-53,x0-40,cy+53,'#fcfbf7')
    text(x0-53,cy,mm(h),27,ink,600,'middle',-90)
    text(x0,y0+51,'X 0  /  Y 0',18,muted)
    text(x1,y0+51,'坐标原点为图纸墙轴包围框左下角',20,muted,400,'end')
    line((1380,224),(1380,1294),fine,1.7)
    text(1435,258,'顶面标高',31,ink,700)
    for i,(title,v) in enumerate([('结构板底',mm(c['slab'])),('吊顶完成面',mm(c['soffit'])),('下吊高度',mm(c['drop']))]):
        y=318+50*i;text(1435,y,title,24,muted);text(2004,y,str(v),26,ink,600,'end')
    line((1435,452),(2005,452),fine)
    text(1435,509,'顶面设备',31,ink,700)
    parts=[('防眩筒灯  /  开孔 Φ72',f"{counts['spots']} 只"),('灯槽内口周长',f"{c['trayPerimeter']:.3f} m"),
           ('餐桌吊灯',f"{len(c['pendants'])} 盏"),('线性风口',f"{counts['vents']} 处"),('暖风照明一体机',f"{counts['service']} 台")]
    if not c['zones']:
        parts[0]=('明装筒灯  /  Φ94',f"{counts.get('surface',0)} 只")
    for i,(name,val) in enumerate(parts):
        y=570+55*i;text(1435,y,name,24,muted);text(2004,y,val,25,ink,600,'end')
    line((1435,829),(2005,829),fine)
    if c['pendants']:
        p=c['pendants'][0]
        text(1435,883,'餐灯与桌面',31,ink,700)
        # Elevation sketch with adhesive dimension marks on the right.
        X=1558
        def sy(z):return 1242-112*z
        top=sy(p['ceiling']);bt=sy(p['bottom']);table=sy(.755)
        line((1440,top),(1678,top),ink,5.)
        line((X,top),(X,bt-24),ink,2.)
        raw.append(f'<path d="M{X-36} {bt-10} Q{X-7} {bt-23} {X} {bt-30} Q{X+7} {bt-23} {X+36} {bt-10} Z" fill="{brass}"/>')
        dot(X,bt-6,6,brass,'none')
        line((1440,table),(1678,table),ink,5.4)
        for s in (-1,1):
            line((X+s*77,table),(X+s*87,sy(0)),muted,4.)
        line((1440,sy(0)),(1678,sy(0)),ink,2.)
        line((1665,bt),(1714,bt),muted)
        line((1665,table),(1714,table),muted)
        line((1702,bt),(1702,table),copper,1.9)
        for y in (bt,table):
            line((1696,y+6),(1708,y-6),copper,2.4)
        text(1740,bt+7,f"灯底 +{mm(p['bottom'])}",23,ink)
        text(1740,(bt+table)/2+8,f"净距 {mm(p['aboveTable'])}",25,copper,700)
        text(1740,table+8,'桌面 +755',23,ink)
        text(1740,1248,'完成地面 ±0',23,muted)
    else:
        text(1435,893,'定位依据',30,ink,700)
        text(1435,947,'详见同名灯位坐标表。',24,muted)
    line((88,1143),(1324,1143),fine)
    for i,(kind,title) in enumerate([('s','筒灯'),('p','餐吊灯'),('c','槽内灯带'),('z','下吊范围')]):
        x=137+277*i;y=1221
        if kind=='s':spot(x,y)
        if kind=='p':pendant(x,y)
        if kind=='c':line((x-28,y),(x+28,y),brass,3.8,'10 5')
        if kind=='z':rect(x-24,y-15,x+24,y+15,'#eaece7',fine)
        text(x+47,y+8,title,24,muted)
    line((88,1316),(2012,1316),ink,2.3)
    text(88,1371,'概念方案    /    依据图纸与布置参数生成',26,ink,600)
    text(88,1413,'灯槽内口周长仅用于几何核对。设备、梁位、风管、检修和电气条件须现场复核。',22,muted)
    text(2005,1389,'RCP    01',34,ink,700,'end')
    raw.append('</g></svg>')
    return '\n'.join(raw)

def export(folder,cad,design,plan,prefix='天花与照明'):
    folder=Path(folder)
    folder.mkdir(exist_ok=True,parents=True)
    if __package__:
        from .rcp import drawing
    else:
        from rcp import drawing
    (folder/(prefix+'-灯位.dxf')).write_text(drawing(cad,design),encoding='ascii',newline='\r\n')
    path=folder/(prefix+'.svg')
    path.write_text(plan_svg(cad,design,plan),'utf8')
    (folder/(prefix+'-坐标.csv')).write_text(schedule(design),'utf-8-sig',newline='')
    if design['ceiling'].get('holeMargins'):
        with (folder/(prefix+'-孔边余量.csv')).open('w',encoding='utf-8-sig',newline='') as dst:
            writer=csv.writer(dst)
            writer.writerow(['筒灯','相对 X / mm','相对 Y / mm','最近参照','几何余量 / mm','距灯槽背板投影 / mm','方案预留 / mm'])
            for row in design['ceiling']['holeMargins']:
                writer.writerow([row['id'],mm(row['x']),mm(row['y']),row['nearest'],row['gapMm'],
                                 row.get('coveGapMm',''),mm(design['ceiling']['spotReserve'])])
    return path
