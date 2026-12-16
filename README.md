# 中山大学东校园 · 3D 漫游

**[在线体验 Demo](https://sysu-east.skywc.com/)** · <https://sysu-east.skywc.com/>

从北门牌坊望向图书馆，沿着逸仙大道走过中山先生像。换个角度，飞到中环路上空，看看每天上课经过的天桥和隧道。

这是一个用 Three.js 重建的中山大学广州校区东校园。手机和电脑都能直接打开，点击下方全景图就能出发。

[![中山大学东校园三维全景，从北门沿逸仙大道望向图书馆](docs/campus-overview.png)](https://sysu-east.skywc.com/)

## 选一条熟悉的路

**从北门进校园** · [北门牌坊](https://sysu-east.skywc.com/#north-gate) → [中山先生像](https://sysu-east.skywc.com/#statue) → [图书馆前后的坡地](https://sysu-east.skywc.com/#library-hill)

**从生活区去上课** · [明德园北门](https://sysu-east.skywc.com/#mingde) → [中环路天桥](https://sysu-east.skywc.com/#bridge) → [教学区南门](https://sysu-east.skywc.com/#south-gate) → [公共教学楼东侧](https://sysu-east.skywc.com/#teaching)

平时更常走隧道？从[学生活动中心旁的南口](https://sysu-east.skywc.com/#tunnel)进去，另一头就是[西田径场旁的北口](https://sysu-east.skywc.com/#north-tunnel)。

## 自由探索

- 拖动旋转视角，用滚轮或双指缩放。点击地标或搜索地点，可以直接飞到楼前。
- 想先逛一圈，点击底部的「自动漫游」。左下角默认打开本项目的校园地图，原版平面图、立体图、高德地图和卫星图按需加载。
- 记得哪段路的坡度、哪座楼的外观跟模型不一样？欢迎[提交反馈](https://github.com/xy3xy3/sysu-east-web/issues)，附上地点和观察方向，方便对照修改。

### 奶蛙漫游

底部选择「奶蛙漫游」，从北门开始步行。靠近停放的小蓝车可以上车，骑到想逛的地方停下来再下车。

- 电脑：`WASD` 移动 / 控制单车方向，点击场景锁定并隐藏鼠标，移动鼠标看四周（也可拖动）。`V` 切换视角，`F` 上下车；先按一次 `Esc` 解锁，再按一次退出漫游。
- 手机：左侧摇杆移动，拖动画面转向；用屏幕上的按钮切换视角、上下车或回到全景。
- 电脑按 `M` 或点击小地图，打开校园地图后右键传送（Mac 也可 Control＋点按）；手机打开地图后点「点选传送」。地图旁的其他资料图不支持传送。
- 步行进入可游水域会切到蛙泳，靠近岸边朝岸上走，若岸边稍高可按空格攀岸。单车不能骑进水里。
- 站稳后按 H 捧腹大笑，按 B 把小蓝车叫到附近；手机有「大笑」「召车」按钮。移动或跳跃可以打断大笑。骑行时长按 S（手机向下拉摇杆），刹停后会低速退车；空格或手机刹车按钮只刹车。

漫游时画面会按运行情况调整分辨率和近处树冠的细节。桌面有更细的近景阴影；手机优先保留流畅操作。校内河渠的真实倒影会按距离及画面变化更新，静止时复用上一张反射图。

本项目为非官方校园复刻。建筑和道路布局参考校园地图、卫星图及航拍画面，楼高、坡度和部分立面细节为估算，实际通行请以现场为准。

## 本地运行

准备好 Node.js 24 和 pnpm，在项目目录中运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的本地地址即可预览。运行 `pnpm build` 生成静态网站，推送到 `master` 分支后，GitHub Actions 会自动部署到 GitHub Pages。
