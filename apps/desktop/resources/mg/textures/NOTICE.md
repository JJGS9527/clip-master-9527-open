# Vox2 图文片的真实材质底

这些图是 Vox2 场景（`resources/mg/kit/reel.js`）默认用的底：镜头没写底、或者写了材质名（纸、牛皮纸、绒布、桌垫、木桌、大理石……）时，
画的是这些真实照片，不是程序生成的纯色 / 渐变。

全部是 **CC0 1.0（公共领域）**，可以商用、可以改、不用署名。这里记下出处方便核对：

| 文件 | 来源 | 原名 |
| --- | --- | --- |
| paper.jpg | ambientCG | Paper002（2K，Color 贴图，缩到 1536） |
| kraft.jpg | ambientCG | Paper006 |
| crumple.jpg | ambientCG | Paper003 |
| cardboard.jpg | ambientCG | Cardboard004 |
| plaster.jpg | ambientCG | Plaster001 |
| concrete.jpg | ambientCG | Concrete034 |
| linen.jpg | ambientCG | Fabric062（1K） |
| felt.jpg | ambientCG | Fabric034（1K） |
| cork.jpg | ambientCG | Cork003（1K） |
| wood.jpg | ambientCG | Wood058 |
| darkwood.jpg | ambientCG | Wood051 |
| marble.jpg | ambientCG | Marble012 |
| blackmarble.jpg | ambientCG | Marble016 |
| leather.jpg | ambientCG | Leather026（1K） |
| sky.jpg | Poly Haven | kloofendal_48d_partly_cloudy_puresky（色调映射 JPG，按 47° 仰角透视展开成 2400×2400） |

- ambientCG：https://ambientcg.com （License: CC0 1.0 Universal）
- Poly Haven：https://polyhaven.com （License: CC0）

除 sky.jpg 外都是**无缝平铺**的材质贴图：引擎按原尺寸平铺，镜头摇多远都铺得满，不需要镜像拼接。
