# Mimic GNM Studio

[English](README.md) · **简体中文**

**用照片或短视频制作三维头模，再用普通摄像头驱动表情。** Mimic 将角色建模、外观编辑和实时面捕分成两个可以独立使用的工具。你可以直接在浏览器里试用内置角色，也可以用 ComfyUI 在本地拟合人物，把结果带回编辑器继续捏脸、贴图、做发型，最后导出带绑定的 GLB。

[编辑器使用指南](docs/guide.md) · [更新日志](CHANGELOG.md) · [ComfyUI 安装与排错](ComfyUI-MimicStudio/README.md) · [照片工作流](ComfyUI-MimicStudio/example_workflows/Mimic_Reference.json) · [视频工作流](ComfyUI-MimicStudio/example_workflows/Mimic_Video.json)

![Mimic 全头贴图预览和 AnyHair 发型库，示例已加载蓝色高清发型](docs/studio.png)

## 项目特色

| 功能 | 可以做什么 |
| --- | --- |
| 角色建模 | 选择摄像头、内置脸型或同一人的 1–5 张参考图。ComfyUI 还可以从单人短视频采样，结合多个角度估计一套固定脸型。 |
| 外观编辑 | 调整五官、表情、头颈姿态和视线。单独提取正面照贴图时保留现有脸型，可选 1K、2K 或 4K。 |
| 预览与布光 | 中英文界面，在全头和面具间切换，用拓扑、线框、银色和贴图模式检查细节，调整灯光。 |
| AnyHair 发型 | 27 款轻量预设，按款加载高清模型。可调发色、发束和光泽，在支持 WebGPU 的设备上体验发丝动态。 |
| 面捕与回放 | 单人摄像头实时驱动，可录制渲染视频或保存动作 JSON，导入动作后回放。视频格式取决于浏览器。 |
| 资产导出 | 普通 GLB 保存当前姿势，带绑定 GLB 提供中性头模、52 个表情通道、头颈和双眼骨骼。 |

## 发行版本下载（v1.2.0）

在 GitHub [Releases](https://github.com/zere111ai/Mimic-GNM-Studio/releases) 中提供两个独立打包版本，按使用场景选择：

| 版本 | 打包文件 | 体积 | 包含内容 | 适用场景 |
| --- | --- | --- | --- | --- |
| **压缩版（Toy 轻量版）** | `Mimic-GNM-Studio-Toy-Lite-v1.2.zip` | **~44.5 MB**（< 50 MB） | 精简压缩内置 51 表情精修头模（12.96 MB WebP + 形态键优化）+ 27 款轻量 AnyHair 发型 + 全量 Toy 白名单后缀（`.dat`）+ 零外链 + 手机前置摄像头与安全区适配 | 直接上传 **B 站 Toy 平台** 或轻量静态站点托管 |
| **完整高清版（Full HD）** | `Mimic-GNM-Studio-Full-HD-v1.2.zip` | **~380 MB** | 无损高清原版 51 表情头模（原始高清 PNG 贴图 + 全量形态键）+ 离线内置全部 **27 款 AnyHair 高清发型 GLB**（点击即用高清版，无需联网拉取）+ 本地一键启动器 | 本地桌面端高清体验、离线演示与高质量录屏 |

### v1.2.0 核心更新
- 新增默认内置的 **51 表情精修头模**，并保留原版 GNM 男/女头模切换；
- 外部 GLB 头模全面解锁 **「表情」面板、「姿态」面板与 AnyHair 27 款发型骨骼绑定联动**；
- 通过四元数共轭变换修复 Mixamo/Humanoit 骨骼头部旋转轴对齐（水平转头、点头、侧倾精准对应）；
- 新增 `mouthClose` 补偿、眼唇防误触死区与 **「校准自然表情（闭嘴睁眼）」** 一键校准；
- 详见 [CHANGELOG.md](CHANGELOG.md)。

## 快速开始 · 浏览器编辑器 1.2

安装 Node.js 22 或更新版本，在项目根目录运行以下命令。基础面捕和编辑功能可以独立使用，无需安装 ComfyUI 或下载推理权重。

```sh
npm ci
npm run dev
```

用近期 Chrome 或 Edge 打开终端显示的本机地址。在「参考图 → 内置」选择角色，再到「面捕」开启摄像头。保持正脸、光线均匀，试着眨眼、张嘴或转头。远程访问摄像头需要 HTTPS。

如需使用 Python 本地服务，安装 Python 3.10+ 后执行以下命令。Windows 完成构建后也可双击 `Start-Mimic.cmd`。

```sh
npm run build
python start_mimic.py
```

启动器默认打开 http://127.0.0.1:3000/ ，端口占用时改用空闲端口。可选的 GMR v4 后端需要额外依赖和权重，见[使用指南](docs/guide.md)。

## 从 ComfyUI 到实时面捕

1. **安装节点**　将 [ComfyUI-MimicStudio](ComfyUI-MimicStudio) 子目录复制到 `ComfyUI/custom_nodes/`。按[节点说明](ComfyUI-MimicStudio/README.md)安装依赖并下载、校验模型。已有 LHNodes GNM Studio 的用户可以复用兼容资源。
2. **选择输入**　将照片或视频工作流 JSON 拖入 ComfyUI。照片优先使用自然表情、无遮挡的正脸和左右斜侧脸。视频可先试 2–4 秒缓慢转头的单人片段。
3. **导入角色**　在 `ComfyUI/output/Mimic/` 对应角色目录找到 `character.glb` 或 `identity.npz`。从「参考图 → 导入角色」任选其一，保持「仅加载网格和绑定」未选中。
4. **保留脸型，替换外观**　进入 GNM 编辑模式后，选「上传正面照 · 仅提取贴图」。使用「添加照片」会重新拟合脸型。在全头、实体模式下选择发型，绿色边框代表简化版，蓝色代表已加载完整版。
5. **驱动和保存**　在「面捕」开启摄像头即可驱动已导入的角色。「参考图 → 摄像头」会换成镜头前的脸型。保存本地预设后，切到全头、实体、贴图模式，选择「导出带绑定 GLB」。

## 文件与兼容性

- **继续编辑**请保留工作流原始输出和浏览器预设。预设按浏览器与站点地址保存，不含发丝求解结果。第三方 GLB、VRM、已修改拓扑的头模和成品 GLB 使用通用导入，能驱动哪些表情取决于模型绑定。
- **带绑定导出**包括当前材质和可见发型。发丝动态、GPU 额外子发丝、专用着色器、灯光和录制动作不会烘焙进 GLB。动作请另存为 JSON。
- **性能**建议先使用 1K 贴图和简化发型，再逐步增加纹理分辨率和发丝密度。仓库包含编辑器用的量化身份基底，不含原始推理权重或整套高清发型。高清文件名见[对应表](full-models.json)。
- **隐私**默认摄像头跟踪在浏览器本机完成。可选 GMR 推理会将裁剪后的参考图发送到当前站点的后端。使用他人肖像前请取得授权，妥善保管含面部信息的模型和录制文件。

## 技术与致谢

项目使用 [Google GNM](https://github.com/google/GNM)、[GMR v4](https://huggingface.co/google/gmr-v4)、[MediaPipe](https://github.com/google-ai-edge/mediapipe)、[Three.js](https://threejs.org/) 和 [AnyHair](https://github.com/baitouwuya/any-hair)。ComfyUI 运行时代码基于 [LHNodes GNM Studio](https://github.com/zere111ai/ComfyUI-LHNodes/tree/main/gnm_studio) 适配。

第三方代码和资源的来源、修改说明与许可见[编辑器声明](public/NOTICE.txt)、[许可证目录](public/licenses)、[AnyHair 许可](public/anyhair/LICENSE.txt)和[节点声明](ComfyUI-MimicStudio/NOTICE.txt)。
