# ComfyUI-MimicStudio 1.0 · 原生 GNM 头模与面捕绑定

第一阶段提供视频建模、参考图建模、蓝色三维预览和带绑定的 GLB 导出。只在本机推理。可独立安装，也可和 LHNodes 共存。使用近期 ComfyUI 和 Python 3.12 或 3.13（需支持 ai-edge-litert 2.5 的平台）。

## 换机安装

1. 解压插件包至 ComfyUI/custom_nodes/。确认存在 ComfyUI/custom_nodes/ComfyUI-MimicStudio/__init__.py，避免同名目录套两层。
2. 如果 LHNodes 的 GNM Studio 已经能运行，默认会读取其 gnm_studio/deps 和下列模型。可以先直接重启 ComfyUI 试用。缺少依赖时按第 3 步安装。
3. 新电脑请在安装后的插件目录用 Python 3.12 或 3.13 执行 `python download_models.py` 下载并校验模型，或将已有的 Mimic-GNM-Models.zip 解压到 ComfyUI/models/。Windows 便携版在插件目录双击 Install-Windows.cmd，联网安装 Python 依赖到该插件的 deps 文件夹并校验权重。无需安装 Node.js。普通虚拟环境请激活 ComfyUI 的 Python，在插件目录执行以下命令。

    python -m pip install --upgrade --target deps -r requirements.txt
    python check.py

4. 重启 ComfyUI 并刷新浏览器。把 example_workflows 里的 JSON 拖入画布。重新选择自己的照片或视频，点击运行。首次建议使用参考图工作流。

模型包仅包含离线权重，不含 ComfyUI、Python、PyTorch 或平台相关的 Python 安装包。断网使用前请先完成依赖安装。如需提前下载依赖，可在同系统、架构、Python 版本的电脑上用 python -m pip download -r requirements.txt -d wheels，再将 wheels 文件夹一并拷贝，用 python -m pip install --no-index --find-links wheels --target deps -r requirements.txt 安装。建议系统内存 16 GB 起，首次加载较慢。请留至少 6 GB 磁盘空间。

## 模型路径

    ComfyUI/models/gnm/
        glr-v4/metadata.json
        glr-v4/model.tflite
        gmr-v4/metadata.json
        gmr-v4/model.tflite
        gnm-v4/gnm_head.npz

可设置环境变量 MIMIC_GNM_DIR 指向 gnm 目录。若无法下载大压缩包，可在插件目录运行 python download_models.py 从 Google 的 Hugging Face 仓库下载并校验这五个文件。已存在但版本不同的文件不会自动覆盖。模型不随节点运行自动下载。

## 两套工作流

- Mimic_Reference.json。接入 1 至 5 张同一人的清晰单人照片。第一张接 image，其余可以复制 Load Image 接到 image_2 至 image_5，允许不同分辨率。建议正脸、左右各 20° 和 40°，自然表情。支持 IMAGE 批次，总数最多 5 张。
- Mimic_Video.json。使用内置 Load Video 和 Get Video Components。先用 2–4 秒、短边 512 的单人视频，缓慢左右转头。samples 默认均匀采样 12 帧，最多 96 帧。上游仍会解码整段视频，长视频请先剪短。
- 两条路径都使用 GLR 检测和带相机参数的 GMR。视频在采样帧上跟踪。人脸未检出的样本会跳过。以有效样本的 253 维身份系数逐维中位数锁定人物，使用原生 HEAD 身份基底计算中性网格和关节。strength 设 1 使用估计结果，0 返回标准头模。多视角统计不能恢复所有被遮挡的几何细节。
- Preview 节点显示有效样本数，拖动旋转，滚轮缩放，双击复位。Azure 为蓝色，Silver 为灰色。预览用临时中性 GLB，不带表情。预览和导出节点各自选择颜色。
- Export 节点输出到 ComfyUI/output/Mimic/角色名_随机编号/。character.glb 是可驱动头模。identity.npz 保留身份系数及有效样本信息，不含照片或视频。此版本未提供 NPZ 回读节点。角色文件包含面部信息，请妥善保管。

## 绑定和面捕

使用 Google GNM v4 HEAD 拓扑、原生 UV、蒙皮权重和个体化关节。4 根骨骼是 Neck、Head、LeftEye、RightEye。通过同拓扑 OpenXR 表情位移和眼球旋转近似生成 52 个 ARKit 风格名称的 Morph Targets，含 tongueOut。它们是近似映射，非逐人训练。请避免同时用眼骨骼和眼球形变驱动相同的视线。面捕设备必须提供对应信号才会触发动作。MediaPipe 默认没有可靠的伸舌信号。导出是中性可驱动模型，未烘焙驱动视频的逐帧动作，也不含照片肤色、发型或捏脸编辑器。

按[编辑器启动说明](../README.md)运行 Mimic，进入「参考图 → 导入角色」选 character.glb，保留「仅加载网格和绑定」为未选中状态，再开启面捕。

## 排查

- 找不到 LoadVideo 或 GetVideoComponents 时请更新 ComfyUI。若预览控件未出现，刷新网页并检查 WebGL2。即使前端预览失败也可以从 output/Mimic 取文件。
- 运行 check.py 检查依赖及权重。出现 No face found 时换清晰且无遮挡的正脸。进程无报错退出时先检查可用内存。
- 工作流输出、ComfyUI 临时预览及浏览器下载文件均由使用者自行管理。模型输入会在本地短时写入系统临时目录，推理结束后清理。

前端已预编译。源码 preview.src.js 依赖 three，通过 esbuild 打包为 web/mimic.js，保留对 ComfyUI ../../scripts/app.js 和 ../../scripts/api.js 的外部引用。第三方来源见 NOTICE.txt 和 runtime/LICENSE。
