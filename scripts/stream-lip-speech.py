"""Generate short supervised Mandarin speech pairs, with token durations reported by the local Kokoro model."""
import sys,json,random,time,hashlib
import numpy as np
from scipy.signal import resample_poly
from scipy.io import wavfile
from pathlib import Path
import onnxruntime as ort
model,out=map(Path,sys.argv[1:3])
out.mkdir(parents=True,exist_ok=True)
opts=ort.SessionOptions()
opts.intra_op_num_threads=4
opts.inter_op_num_threads=1
session=ort.InferenceSession(str(model/'model.onnx'),sess_options=opts,providers=['CPUExecutionProvider'])
meta=session.get_modelmeta().custom_metadata_map
names=meta['speaker_names'].split(',')
voices=np.fromfile(model/'voices.bin',np.float32).reshape(-1,510,256)
assert len(names)==len(voices)
zh=[i for i,n in enumerate(names) if n.startswith(('zm_','zf_'))]
print('voices',[(i,names[i]) for i in zh])
tokens={t.rsplit(' ',1)[0]:int(t.rsplit(' ',1)[1]) for t in (model/'tokens.txt').read_text('utf8').splitlines() if t.strip()}
lex={}
for l in (model/'lexicon-zh.txt').read_text('utf8').splitlines():
    c,*p=l.split()
    if len(c)==1:lex[c]=p
rng=random.Random(23051)
subjects='妈妈 爸爸 妹妹 哥哥 邻居 远方的朋友 小熊 我们 他们 你们 许多人 摄影师 李老师 小朋友 主持人 研究员 孩子们 叔叔 王师傅 老同学 乐队的朋友 大家'.split()
times='清晨 后天中午 春天 今天夜里 深秋的午后 一个晴朗的周末 傍晚 五月初 暴雨过后 天刚亮 半夜十二点 大年初一 昨天下午 毕业那天'.split()
places='博物馆旁边 山坡上 河边的公园 图书馆门口 咖啡馆 屋子里 游泳池边 外面的广场 石桥附近 竹林里 田野上 教室里 公共汽车站 写字楼门前 瀑布旁边'.split()
verbs='拍了很多照片 准备好了面包和牛奶 练习普通话 发现了一条小路 打起了乒乓球 准备出发 吹着口哨 买了一束鲜花 看见一只飞鸟 学习编程 发现了新的问题 捡起一把雨伞 认真讨论地图 反复播放音乐 望着远处的白云 分享自己的秘密 慢慢地跑步 忙着安排明天的工作 聊起了有趣的故事 读了一篇短文'.split()
utterances='''门口的白猫没有跑远,它只是去找朋友了.
多喝水,保持充足睡眠,每天散步半小时.
镜头慢慢推近,别忘了把曝光调低一点.
为什么不试一试,换个方向也许更快.
现在请睁开眼睛,看一看周围有什么变化.
不会游泳别着急,先把呼吸练好.
葡萄柚的味道有一点酸,不知道你喜欢吗.
今天我们重点练习闭口音,比如爸爸妈妈和泡泡.
泡沫漂浮在湖面上,风一吹就散开了.
如果觉得这期有用,欢迎分享给朋友.
我们需要一个清晰准确的答案.
面条,米饭,苹果派,你最爱哪一种.
播放之前,请确认麦克风和耳机已经连接.
你们有没有碰到过这样的问题.
刚才那一幕,其实只拍了两分钟.
鸟儿从蓝天飞过,落在屋顶上.
一步一步慢慢来,不必太着急.
雨停了,空气里都是青草的气味.
我把屏幕放大了一点,方便大家看清细节.
请用最舒服的音量,读出下面这段文字.
色彩鲜明的画面,搭配舒缓柔和的音乐.
注意每个小变化,边听边看会有新的发现.
我们把前面的片段重新排列,再播放一遍.
什么都不用准备,拿起手机就可以出门.
可以听清我说的话吗,稍等一下.
我相信每个人都能拍出自己的故事.
你听,外面的风又吹起来了.
先从基础开始,每天练习五分钟.
梦想离我们并不遥远,只要愿意继续走下去.
新的一天开始了,欢迎回到我们的频道.'''.splitlines()
held=['清风穿过窗户,把书桌上的明信片吹到了地上.','小明拿出画笔,在白纸上画了三朵红花.','海浪拍打礁石,岸边的渔船摇摇晃晃.','我爱吃葡萄,也爱吃甜甜的蜜桃.','录音结束以后,我们再听一遍,看看嘴唇闭得好不好.','我们去北方看雪吧,那里有美丽的冰灯.','请把麦克风往旁边移一点,慢慢说话.','白天的湖水碧蓝,夜里像一面镜子.']
def synth(text,who,speed):
    chars=[];phone=['#']
    for ch in text:
        raw=lex.get(ch,[ch])
        pp=[p for p in raw if p in tokens]
        if not pp:continue
        chars.append((ch,len(phone),len(pp)))
        phone.extend(pp)
    phone.append('#')
    ids=[tokens.get(p,0) for p in phone]
    wave,dur=session.run(None,{'tokens':np.array(ids,np.int64)[None],'style':voices[who,len(ids)-3][None],'speed':np.array([speed],np.float32)})
    dur=dur.ravel()
    if len(dur)!=len(ids):raise ValueError((len(ids),dur.shape))
    assert abs(len(wave)-dur.sum()*600)<1000,(len(wave),dur.sum()*600)
    x=resample_poly(wave.ravel(),2,3).astype('float32')
    return x,phone,dur,chars
def generate(i):
    test=i<0
    if test:
        text=held[-i-1]
        who=zh[i%2-2]
    else:
        if i%3==0:
            text=utterances[i//3%len(utterances)]
        else:
            sub=rng.choice(subjects);place=rng.choice(places);verb=rng.choice(verbs);when=rng.choice(times)
            text=(when+','+sub+'在'+place+verb+'.' if i%2 else sub+'在'+place+verb+','+rng.choice(subjects)+'也'+rng.choice(verbs)+'.')
        who=rng.choice(zh[:-2])
    speed=rng.uniform(.84,1.25)
    file=out/(('check%02d'%-i) if test else ('train%04d'%i))
    if file.with_suffix('.npz').exists():return 0
    x,phones,dur,chars=synth(text,who,speed)
    np.savez(file.with_suffix('.npz'),wave=x,tokens=phones,duration=dur,speaker=names[who],text=text,chars=np.array(chars))
    if test:
        wavfile.write(str(file.with_suffix('.wav')),16000,np.int16(x.clip(-1,1)*32767))
    return len(x)/16000
start=time.time();seconds=0
for i in range(-8,int(sys.argv[3])):
    seconds+=generate(i)
    if i%10==0 or i<0:print(i,round(seconds,1),round(time.time()-start,2),flush=True)
