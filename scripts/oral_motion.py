"""Training-only visible surface parser and bidirectional flow in lip coordinates.
No cross-shot recursion. All appearance statistics are fitted on the training split.
"""
import cv2, numpy as np
import torch
from torch import nn
import torch.nn.functional as F

def spatial(rgb):
    n,_,h,w=rgb.shape
    x=torch.linspace(-1,1,w,device=rgb.device)
    y=(torch.arange(h,device=rgb.device)-11.5)/40
    v,u=torch.meshgrid(y,x,indexing='ij')
    return u[None,None].expand(n,-1,-1,-1),v[None,None].expand(n,-1,-1,-1)

def visible_seeds(im):
    """Soft labels for enamel and exposed tongue, not anatomical ground truth."""
    u,v=spatial(im)
    r,g,b=im.split(1,dim=1)
    outer=torch.cat([im[:,:,2:9],im[:,:,55:62]],2)[:,:,:,18:78].mean((2,3),keepdim=True)
    base=outer[:,1:2]
    ratio=g/(r+.018)
    neutral=ratio-base/(outer[:,:1]+.018)
    # Estimate relative colour separately per frame to accommodate light and
    # complexion. Protect the regions where vermilion can overlap the strip.
    interior=((.94-u.abs())*6).clamp(0,1)*((v>0)&(v<1))
    tooth=interior*torch.sigmoid(39*(neutral-.075))*torch.sigmoid(39*(g-.70*base-.028))
    tooth=F.avg_pool2d(tooth,3,1,1)
    # At a closed interdental gap the two rows cannot be unambiguously split.
    # Split crowns at a local dark valley. Avoid cutting a single exposed
    # row into two when there is no separation across the incisors.
    row=tooth[:,:,:,25:71].mean(3,keepdim=True)
    valley=row[:,:,26:40].argmin(2,keepdim=True)+26
    split=(valley-11.5)/40
    gap=row.gather(2,valley)
    upper=(row[:,:,:29].amax(2,keepdim=True)-gap).clamp(0,1)
    bottom=(row[:,:,39:52].amax(2,keepdim=True)-gap).clamp(0,1)
    both=(torch.minimum(upper,bottom)*5).clamp(0,1)
    center=(row*v).sum(2,keepdim=True)/row.sum(2,keepdim=True).clamp(min=.02)
    lower=tooth*(both*torch.sigmoid(35*(v-split))+(1-both)*torch.sigmoid(29*(center-.62)))
    tongue=interior*torch.sigmoid(26*(v-.365))*torch.sigmoid(38*(.91-v))
    # At the lower vermilion margin the skin is also red. Require visible
    # texture and an edge towards the cavity, taper to zero at the seal.
    band=torch.sigmoid(25*(.60-u.abs()))*torch.sigmoid(40*(.82-v))
    contrast=(r-F.avg_pool2d(r,11,1,5,count_include_pad=False)).abs()
    tongue=tongue*band*torch.sigmoid(29*(.054-neutral))*torch.sigmoid(30*(r-.60*outer[:,:1]))
    tongue=tongue*(.35+.65*torch.sigmoid((contrast-.012)*95))*(1-tooth)
    return torch.cat([1-tooth-tongue,tooth-lower,lower,tongue],1).clamp(0,1)

def features(x):
    u,v=spatial(x)
    diff=x-F.avg_pool2d(x,5,1,2,count_include_pad=False)
    return torch.cat([x,3*diff,u,v,x[:,1:2]/(x[:,:1]+.025)],1)

class SurfaceNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.body=nn.Sequential(nn.Conv2d(9,16,3,padding=1),nn.SiLU(),nn.Conv2d(16,16,3,padding=2,dilation=2),
            nn.SiLU(),nn.Conv2d(16,12,3,padding=1),nn.SiLU(),nn.Conv2d(12,4,1))
    def forward(self,x):
        return self.body(features(x))

def teach(rgb,ids):
    net=SurfaceNet().to(rgb.device)
    opt=torch.optim.AdamW(net.parameters(),lr=.008)
    labels=visible_seeds(rgb)
    for step in range(150 if rgb.is_cuda else 80):
        ix=ids[torch.randint(len(ids),(9,),device=rgb.device)]
        target=labels[ix]
        frame=rgb[ix]
        if step%2:frame,target=frame.flip(3),target.flip(3)
        jitter=torch.rand((len(ix),1,1,1),device=rgb.device)*.24+.88
        logits=net(frame*jitter)
        certainty=.25+target.amax(1,keepdim=True).square()
        w=torch.where(target[:,:1]>.8,.28,1.)
        loss=-(w*certainty*target*logits.log_softmax(1)).sum(1).mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
    return net.eval()

def warp(x,flow):
    y,u=torch.meshgrid(torch.arange(64,device=x.device),torch.arange(96,device=x.device),indexing='ij')
    grid=torch.stack([(u+flow[:,0])/47.5-1,(y+flow[:,1])/31.5-1],3)
    return F.grid_sample(x,grid,align_corners=True,padding_mode='border')

def optical(frames,ids,device):
    """b[t] maps target t to t-1 in the aligned strips. Ignore disocclusions
    and inconsistent forward/backward matches using a round-trip check."""
    a=np.zeros((len(frames),64,96,2),np.float32)
    b=np.zeros_like(a)
    gray=[cv2.cvtColor(i,cv2.COLOR_RGB2GRAY) for i in frames]
    def solve(i,j):return cv2.calcOpticalFlowFarneback(gray[i],gray[j],None,.5,2,11,3,5,1.1,0)
    for j in ids.cpu().tolist():
        b[j+1]=solve(j+1,j)
        a[j+1]=solve(j,j+1)
    fwd,back=[torch.as_tensor(q,device=device).permute(0,3,1,2) for q in (a,b)]
    residual=back+warp(fwd,back)
    cert=torch.exp(-1.2*residual.square().sum(1,keepdim=True))*(back.abs().amax(1,keepdim=True)<5.)
    valid=torch.zeros(len(frames),1,1,1,device=device)
    valid[ids+1]=1
    return back.clamp(-4,4),cert*valid

@torch.no_grad()
def targets(net,im,flow,conf,high):
    seeds=visible_seeds(im)
    probs=torch.cat([net(x).softmax(1) for x in im.split(24)])
    sem=.65*probs+.35*seeds
    prev=warp(torch.roll(sem,1,0),flow)
    sem=sem+.27*conf*(prev-sem)
    u,v=spatial(im)
    bound=((v>0)&(v<1))*((.97-u.abs())*6).clamp(0,1)
    enamel=(sem[:,1:2]+sem[:,2:3])*bound
    tongue=sem[:,3:4]*bound*torch.sigmoid(28*(.65-u.abs()))*torch.sigmoid(45*(.86-v))
    # Estimate the front visible edge of a tongue using soft cumulative
    # occupancy. This proxy vanishes under teeth. It is not 3D tongue truth.
    tip=tongue*torch.exp(-.27*tongue.cumsum(2)-4.8*u.square())*(1-enamel)
    tip=(tip*2).clamp(0,1)
    ridge=(high(.28*im[:,:1]+.59*im[:,1:2]+.13*im[:,2:3])*6).clamp(-1,1)
    return torch.cat([enamel,tongue,ridge,sem[:,2:3]*bound,tip],1)

def trajectory(y):
    u,v=spatial(y)
    den=y.sum((2,3)).clamp(min=3.)
    return torch.cat([(y*u).sum((2,3))/den,(y*v).sum((2,3))/den],1)
