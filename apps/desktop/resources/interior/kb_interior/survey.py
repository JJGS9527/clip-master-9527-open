"""Blank field record. Keep model tolerances and site tolerances independent."""
import csv
import hashlib
import json
import math
from pathlib import Path
from . import drawings


def rows(cad, design, plan, measured):
    records = []
    c = design['ceiling']
    def add(group, label, value=None, note='', unit='mm'):
        if value is None:
            unit = ''
        if isinstance(value, float):
            if not math.isfinite(value):
                raise ValueError('现场复核单有非有限尺寸')
            value = round(value, 3)
        records.append(dict(group=group, label=label, target=value, note=note, unit=unit))
    def mm(m):
        return round(float(m)*1000, 3)
    def pos(group, tag, x, y):
        add(group, tag+' · X', mm(x))
        add(group, tag+' · Y', mm(y))
    def actual(name):
        for record in measured['checks']:
            if record['item'] == name or record['item'].startswith(name+' '):
                if record['passed']:
                    return record['actual']
        return None
    base = '基准与洞口'
    add(base, '现场原点和完成面基准线', note='与图中墙轴范围左下角及完成地面零点对齐，记录定位基准和方向')
    for a, length in zip('XY', cad['size']):
        add(base, '墙轴范围 · '+a, mm(length), '轴线跨度，不能作为室内净尺寸')
    add(base, '结构板底标高', mm(cad['height']), '复尺时扣清地面做法，另记最低梁底和管线')
    add(base, '梁底、管线及结构限制', note='记录现场坐标、标高和设备检修条件')
    count = dict(door=0, window=0)
    for wall in cad['walls']:
        for cut in wall['openings']:
            k = cut['kind']
            count[k] += 1
            name = ('门洞' if k=='door' else '窗洞')+f' {count[k]:02d}'
            t = .5*(cut['start']+cut['end'])/wall['length']
            center = [a+t*(b-a) for a,b in zip(wall['a'],wall['b'])]
            add(base, name+'宽度', mm(cut['end']-cut['start']),
                f'墙轴中心 ({mm(center[0]):g}, {mm(center[1]):g}) mm，按图核对位置和开向')
    if count['window']:
        add(base,'窗台标高',mm(plan.get('sill', .82)))
        add(base,'窗洞上口',mm(plan.get('windowHead', min(cad['height']-.22, 2.49))))
        add(base,'窗外环境与采光',note='记录朝向、遮挡、现场照片及观察时段')
    if count['door']:
        add(base,'门洞上口',mm(plan.get('doorHead', min(2.22,cad['height']-.18))))
        add(base,'门扇开启与通行',note='复核开向、五金、门套及开启范围与家具的关系')
    lid = '吊顶与设备'
    if c['zones']:
        add(lid,'吊顶底标高',mm(c['soffit']))
        add(lid,'结构板底至吊顶',mm(c['slab']-c['soffit']),'几何总高，尚需扣除板材、龙骨与安装构造')
    add(lid,'设备、管线与预留区',note='复核灯具外径、嵌入深度、驱动位置、龙骨及检修空间')
    for i,zone in enumerate(c['zones'],1):
        if zone.get('tray'):
            x,y,u,v = zone['tray']
            add(lid, f'区 {i} 灯槽内口 · X', mm(u-x), '内口净跨度')
            add(lid, f'区 {i} 灯槽内口 · Y', mm(v-y), '内口净跨度')
        for j,(x,y,length,a) in enumerate(zone.get('vents',[]),1):
            name = f'区 {i} 风口 {j}'
            pos(lid,name,x,y)
            add(lid,name+'长度',mm(length),'复核接管、风向与检修口')
        for j,(x,y,a) in enumerate(zone.get('service',[]),1):
            name = f'区 {i} 暖风设备 {j}'
            pos(lid,name,x,y)
            add(lid,name+'产品与预留',note='604 × 304 mm 为模型面框外形，开孔依据产品资料')
    for k,p in enumerate(c['pendants'],1):
        pos(lid,f'餐吊 {k} 中心',p['x'],p['y'])
        add(lid,f'餐吊 {k} 下沿距地',mm(p['bottom']))
        add(lid,f'餐吊 {k} 下沿至桌面',mm(p['aboveTable']),'结合实物桌高与坐姿视线核对')
    for hole in c.get('holeMargins',[]):
        name = hole['id']
        group = '筒灯定位'
        pos(group,name,hole['x'],hole['y'])
        add(group,name+' 孔径',72,'示例模型开孔，须核对灯体和具体产品')
        add(group,name+' 至'+hole['nearest'],hole['gapMm'],'灯孔边缘的平面距离，隐蔽前复验')
    for j,(x,y) in enumerate(c.get('surface',[]),1):
        pos('筒灯定位',f'明装 S{j:02d}',x,y)
    group = '家具与动线'
    for label in ('书桌高度','鞋柜收顶','厨房备菜台面高度'):
        value = actual(label)
        if value is not None:
            add(group,label,value,'模型表面标高，从完成地面量起')
    for k,p in enumerate(c['pendants'],1):
        add(group,f'餐桌 {k} 桌面标高',mm(p['bottom']-p['aboveTable']))
    for i,length in enumerate(design['usage'].get('afterPull') or [],1):
        add(group,f'餐椅 {i} 后撤后余量',mm(length),'按方案演示距离拉椅，复核实际使用空间')
    add(group,'成品家具及定制柜',note='核对实物型号、外形尺寸、把手、开门与收口')
    add(group,'行走、落座和柜门开启',note='现场按生活动线走一遍，记录受限位置')
    group = '照明与饰面'
    add(group,'主灯设定色温',plan.get('warmth',3200),'模拟值仅作对照，核对选型与现场测试','K')
    for label,detail in (
        ('室内照明与控制','复核回路、调光、眩光、显色、频闪和开关位置'),
        ('桌面与厨房台面','记录照度测点、实测数值、时间和开灯状态'),
        ('柜下光与灯槽','复核见光不见灯、转角亮斑、反射和遮挡'),
        ('卫浴设备与用水区','按项目实际区域核对防水、设备规格及检修资料'),
        ('墙顶与木作','对照实物样板、封边、拼缝、纹理尺度与光泽'),
        ('布艺与石材','记录样板编号、批次、实物触感和光照下的差异'),
        ('同机位完工对照','按方案视点拍摄，记录机位、视高、焦距、时段与照片编号'),
    ):
        add(group,label,note=detail)
    for i,row in enumerate(records,1):
        row['id']=f'R{i:03d}'
    return records


def export(folder,cad,design,plan,measured):
    dest = Path(folder)
    dest.mkdir(exist_ok=True, parents=True)
    data = rows(cad,design,plan,measured)
    # Bind saved measurements to this exact drawing and schedule, including material and light changes.
    key_data = json.dumps([cad,plan,data],ensure_ascii=False,sort_keys=True,allow_nan=False).encode('utf8')
    token = hashlib.sha256(key_data).hexdigest()[:16]
    payload = dict(rows=data, revision=token, checks=measured['total'], matched=measured['passed'])
    with (dest/'现场复核表.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['方案编号','编号','类别','项目','设计参考','单位','记录要点','现场值','约定允差 ±','记录或照片编号'])
        for row in data:
            writer.writerow([token,row['id'],row['group'],row['label'],row['target'],row['unit'],row['note'],'','',''])
    template = Path(__file__).with_name('survey.html').read_text('utf8')
    raw = json.dumps(payload, ensure_ascii=False, separators=(',',':')).replace('<', '\\u003c')
    (dest/'现场复核.html').write_text(template.replace('__FIELD_DATA__',raw),'utf8')
    return len(data)
