const words=`
支持 GLB / VRM / GNM identity.npz|GLB / VRM / GNM identity.npz
已进入 GNM 编辑模式 · 可捏脸、贴图和添加发型|GNM editing enabled · Shape, texture and hair available
捏脸|Sculpt
上传贴图|Textures
试戴发型|Try hair
上传正面照 · 仅提取贴图|Load portrait · Texture only
保持当前脸型和绑定|Preserves the current shape and rig
正在提取面部贴图…|Extracting face texture…
角色已更换，请重新选择照片|Character changed. Select the portrait again
请使用正面照片|Choose a front view
已应用贴图 · 脸型保持不变|Texture applied · Shape preserved
请切换到全头实体模式|Select Full Head and Solid
已导出绑定角色|Rigged character exported
导出带绑定 GLB|Export rigged GLB
中性姿态、表情绑定和当前材质，发型随头骨运动。|Neutral pose, facial rig and current materials. Hair follows the head bone.
缺少 NPZ 解码数据，请使用完整包或导入 character.glb|NPZ data unavailable. Use the complete package or load character.glb
请选择工作流输出的 identity.npz|Choose identity.npz from the Mimic workflow
头模尺寸异常|Invalid head dimensions
头模参数异常|Invalid head parameters
仅加载网格和绑定，跳过贴图及 VRM 插件|Load mesh and rig only, skipping textures and VRM plugins
下载模型诊断报告|Download model diagnostics
未识别到 GLB 文件头，请导出二进制 glTF 2.0|Invalid GLB header. Export as binary glTF 2.0
仅支持 glTF 2.0|Only glTF 2.0 is supported
文件不完整，请重新导出或复制|Incomplete file. Export or copy it again
GLB 缺少 JSON 块|Missing GLB JSON chunk
模型没有可见网格|No visible mesh found
模型引用外置资源，请导出内嵌资源的 GLB|External assets referenced. Export a self-contained GLB
模型引用外部缓冲区，请将 BIN 打包到 GLB|External buffer. Embed the BIN in the GLB
GLB 二进制数据缺失或不完整|Missing or incomplete binary data
贴图未内嵌，请尝试仅加载网格|External textures. Try mesh-only mode
已加载 · 未检测到表情绑定，可跟随头部旋转|Loaded · No expression rig found. Head rotation available
网格已加载，部分贴图无法读取|Mesh loaded. Some textures could not be read
导入失败 · |Import failed · 
简化版|Lite
完整版|Full
上传完整版|Load full GLB
下载当前原版|Fetch original
移除缓存|Remove local copy
原版 WebGPU|AnyHair WebGPU
重新生成以启用原版渲染|Generate again to enable AnyHair rendering
请选择原始文件名对应的官方 GLB|Choose an official GLB with its original filename
文件大小与官方版本不符|File size does not match the original
模型内容校验失败|Model checksum mismatch
下载失败，请使用本地完整版文件|Download failed. Load a local original GLB
完整版仅在本次会话可用|Full model loaded for this session only
完整版网格预览|Full mesh preview
录制与回放|Record & replay
角色视频|Avatar video
3D 动作|3D motion
开始录制|Start recording
停止录制|Stop recording
开启摄像头或模拟动画后可录制。视频不含原始画面和声音。|Start the camera or demo to record. No camera footage or audio is saved.
下载视频|Save video
下载动作|Save motion
导入动作|Load motion
回放动作|Replay
停止回放|Stop replay
视频录制失败，请尝试仅录制动作|Video failed. Try recording motion only.
录制完成，请下载保存|Recording ready to download
未捕获到帧|No frames captured
正在保存视频…|Saving video…
录制中，请保持标签页可见|Recording. Keep this tab visible.
动作已载入|Motion loaded
请选择有效的 Mimic 动作 JSON|Select a valid Mimic motion JSON
发丝修饰|Hair Grooming
发丝倍数|Children
密度|Density
发丝粗细|Thickness
聚束|Clump
碎发|Flyaways
发丝着色|Hair Shading
发丝光泽|Gloss
粗糙度|Roughness
高光偏移|Highlight Shift
发丝动态|Hair Physics
启用动态|Enable motion
摆动强度|Strength
阻尼|Damping
测试转头|Test head turn
重置|Reset
Solve Hair · 发丝设置|Solve Hair
Generate Groom · 生成发丝|Generate Groom
头发风格|Head Hair Style
风格化 / 默认|Stylized / Default
写实细发|Realistic Fine
蓬松凌乱|Tousled
外观 · 实时调整|Look-Dev · Live
发梢收细|Tip Taper
毛躁与波浪|Frizz / Wave
发根阴影|Root Shadow
颜色对比|Color Contrast
饱和度|Saturation
发束变化|Lock Variation
每根点数|Points
正面方向|Front Axis
自动|Auto
分缝|Parting
中分|Center
左分|Left
右分|Right
发旋|Whorl
流向网格|Flow Grid
标准 (10 mm)|Standard (10 mm)
粗略|Coarse
精细|Fine
CPU 线程|CPU Threads
蓬松度|Volume Loft
高密度会增加内存占用和导出体积。|High density increases memory use and export size.
全部 · 27|All · 27
生成发丝|Generate strands
Solve Hair · 生成发丝|Solve Hair
选择缩略图，再展开发丝设置。|Select a thumbnail, then open Solve Hair.
网格预览|Mesh preview
正在载入…|Loading…
发型·灯光·导出|Hair · Light · Export
清除|Clear
移除发型|Remove hair
仅导入发型网格，Y 轴朝上。转换在本机完成。|Hair-only mesh, Y up. Conversion runs locally.
试用示例|Try demo
导入 GLB / OBJ|Import GLB / OBJ
发丝数|Strands
示例网格|Sample mesh
取消转换|Cancel conversion
显示发型|Show hair
保留底层|Mesh base
发色|Hair color
重置位置|Reset fit
大小|Scale
左右|Horizontal
上下|Vertical
前后|Depth
旋转|Rotate
正在生成发丝…|Generating strands…
请选择独立发型网格，最大 32 MB、25 万个三角形|Select a hair-only mesh up to 32 MB and 250,000 triangles
请用本地启动器打开独立窗口，或试用示例|Use the local launcher in a separate tab or try the demo
高斯预览|Gaussian Preview
高斯|Splats
点径|Size
缩小点径可查看分布。眼球和舌头保留网格，GLB 导出原网格。|Reduce size to inspect splats. Eyes and tongue use meshes. GLB exports the original mesh.
灯光随预设保存|Lighting is saved with presets
鼻底羽化|Nose Feather
光源|Lighting
恢复默认|Reset
柔光|Soft
摄影棚|Studio
暖阳|Golden Hour
主光颜色|Key Color
主光方向|Azimuth
主光高度|Elevation
主光强度|Key Light
环境补光|Ambient
轮廓光|Rim Light
导出模型|Export Model
保存当前姿态和材质。静态网格不含绑定、灯光和辅助线。|Save the current pose and materials. Static mesh without rigging, lighting or guide lines.
导出 GLB|Export GLB
请先选择内置或参考脸型|Select a built-in or reference head first.
请先切换至实体模式|Switch to Solid first.
正在导出|Exporting
已生成 GLB 文件|GLB created
导出失败，请检查模型或降低贴图分辨率|Export failed. Check model or reduce resolution.

≈ 为自动估计的转头角度，箭头表示朝向。接近侧面时可能低估。|≈ indicates estimated yaw. Arrows indicate direction. Near-profile angles may be underestimated.
若只看见一侧眼睛且鼻尖位于轮廓线上，点照片下的「标为正侧面」，按图标记七点。普通斜侧照无需标记。|If only one eye is visible and the nose forms the silhouette, choose Mark Profile and follow the seven points. Skip this for three-quarter views.
新增正侧照并标记七点|Add a new profile and mark 7 points
手动|Manual
点击并排查看完整照片|Click to compare the full photo
编辑七点|Edit 7 points
标为正侧面|Mark Profile
恢复自动估计|Use Estimate
已联合拟合。点照片并排查看，点右上角 × 移除。|Views combined. Click a photo to compare or × to remove.
请保留至少一张普通正面或斜侧面照，再标记正侧面。|Keep at least one unmarked front or three-quarter photo.
已应用七点轮廓。此图仅校正侧面深度，不参与贴图提取或 GMR 上传。|Profile applied for depth only. This image is excluded from texture extraction and GMR uploads.
左右朝向均可。按编号点击照片，点错可撤销。仅用于校正鼻、唇和下巴的深度。|Either direction works. Click the photo in order. Undo corrects mistakes. These points guide nose, lip and chin depth.

纯净输出|Clean Output
按 Esc 或双击画面退出|Press Esc or double-click to exit
全头|Full Head
面具|Mask
面捕|Capture
参考图|References
贴图与预设|Materials & Presets
使用指南|Help
拓扑|Edgeflow
贴图|Texture
实体|Solid
透视|X-Ray
剖切|Cutaway
形态|Identity
表情|Expression
姿态|Pose
双击滑杆恢复默认值|Double-click a slider to restore its default
重置视角|Reset View
重置全部|Reset All
摄像头仅在本机处理|Camera frames stay on this device
支持 1–5 张同一人的照片|Use 1–5 photos of the same person
预设保存在当前浏览器|Presets are stored in this browser
调整颈部、头部和双眼的旋转角度|Adjust neck, head and eye rotations
重置姿态|Reset Pose
头部形态主成分|head shape components
重置形态|Reset Identity
手动调节表情和舌形|Facial expression and tongue controls
重置表情|Reset Expression
头部形态|Head Shape
头部|Head
颈部关节|Neck Joint
头部关节|Head Joint
俯仰|Pitch
左右转动|Yaw
侧倾|Roll
视线|Eye Gaze
左眼俯仰|Left Eye Pitch
左眼水平|Left Eye Yaw
右眼俯仰|Right Eye Pitch
右眼水平|Right Eye Yaw
双眼联动|Couple Eye Gaze
口部|Mouth
张嘴|Jaw Open
嘟嘴|Pucker
圆唇|Funnel
抿唇|Seal Lips
左侧微笑|Left Smile
右侧微笑|Right Smile
舌头|Tongue
舌头均值|Tongue Mean
伸舌|Protrusion
舌形|Tongue
试试伸舌|Try Tongue Out
眼部与眉毛|Eyes and Brows
左眼眨眼|Left Blink
右眼眨眼|Right Blink
左眼睁大|Left Eye Wide
右眼睁大|Right Eye Wide
抬眉|Raise Brows
左眉下压|Left Brow Down
右眉下压|Right Brow Down
左眼眯起|Left Squint
右眼眯起|Right Squint
瞳孔大小|Pupil Size
面捕工作室|Capture Studio
捕捉源|Camera Feed
静态预览|Static Preview
开启摄像头|Start Camera
仅使用视频，无需麦克风权限|Video only. No microphone access needed.
模拟动画|Simulate movement
表情数据|Live Expressions
角色预览|Preview
原图|Original
暂停 / 播放|Pause / Play
恢复视角|Reset View
全屏|Full Screen
脸型来源|Identity Source
摄像头|Camera
内置|Built-in
重新采集|Recalibrate
俊朗男生|Male
清秀女生|Female
约 20 岁 · 原创脸型|Original faces · Age 20
添加照片|Add Photos
标记 90° 正侧面|Mark 90° Profile
本地拟合|Local Fit
默认在本机处理。GMR 需确认后发送人脸裁剪图。|Local by default. GMR sends face crops only with your approval.
清空|Clear
脸型强度|Identity Strength
选择对比照片|Choose comparison photo
预览|Preview
并排|Side by Side
叠加|Overlay
透明度|Opacity
同一人 1–5 张，建议正面和左右 20–45°|1–5 views of one person. Include front and 20–45° side views.
请使用本人或经授权的照片|Only use your own or authorized photos.
导入角色|Import Avatar
支持 GLB / VRM 格式|Supports GLB / VRM
贴图与配色|Textures & Colors
皮肤贴图分辨率|Skin Resolution
标准|Standard
高清|High
从正面参考图提取贴图|Extract Texture From Front View
高清模式占用更多显存。请先选择分辨率，再从近正面照提取或上传皮肤贴图。|2K uses more GPU memory. Select a size before extracting or uploading a skin map.
局部贴图校准|Feature Alignment
校准区域|Region
重置当前区域|Reset Region
垂直正值向上。鼻孔纹理建议保持 0%，开口大小和位置请在「手动调整脸型」中调节。|Positive Y moves up. Keep nostril texture at 0%. Adjust opening and position under Identity → Sculpt.
手动调整脸型|Sculpt
皮肤贴图强度|Skin Blend
下载皮肤 UV 模板|Download Skin UV Template
恢复默认材质|Reset Materials
重置脸型调整|Reset Sculpt
我的预设|My Presets
输入预设名称|Preset name
保存当前脸型和贴图|Save Head and Textures
仅存于本浏览器，含可识别的脸型和纹理。清除网站数据会删除预设。|Presets include identifiable geometry and textures. Clearing site data deletes them.
驱动参数|Tracking
重置参数|Reset Tracking
镜像显示|Mirror
显示关键点|Show Landmarks
知道了|Got it
使用 GMR v4 拟合|Fit with GMR v4
取消|Cancel
发送并拟合|Send & Fit
眉毛|Brows
睫毛与眼周|Lashes & Eyes
鼻孔|Nostrils
嘴唇|Lips
水平位置|Horizontal
垂直位置|Vertical
宽度|Width
高度|Height
纹理强度|Texture Strength
间距（向外为正）|Spacing (+ outward)
皮肤|Skin
虹膜|Iris
脸宽|Face Width
下颌宽度|Jaw Width
下巴长度|Chin Length
下巴前突|Chin Projection
眼距|Eye Spacing
眼睛高度|Eye Level
眼睛大小|Eye Size
眼尾倾斜|Eye Tilt
虹膜大小|Iris Size
鼻翼宽度|Nose Width
鼻尖前突|Nose Projection
鼻孔宽度|Nostril Width
鼻孔开口大小|Nostril Opening
鼻孔间距|Nostril Spacing
鼻孔上下位置|Nostril Height
嘴宽|Mouth Width
嘴唇厚度|Lip Fullness
嘴部高度|Mouth Height
方形正面 UV 贴图，普通照片请用上方提取|Square UV map. For photos, use Extract above.
正方形虹膜图，瞳孔居中|Square iris with centered pupil.
单侧眉毛，眉头朝左，透明 PNG|One brow, inner end on left, transparent PNG.
正面嘴唇，透明 PNG|Front view, transparent PNG.
更换|Replace
上传|Upload
请重新提取或上传高清贴图以增加细节|Re-extract or upload a higher resolution map for more detail.
皮肤贴图|Skin Map
请先在参考图中添加一张正面照|Add a front view in References first.
使用照片中的眉毛和嘴唇并清除当前独立眉唇贴图？取消将保留当前材质。|Replace separate brow and lip textures with the photo? Cancel keeps your current materials.
已应用参考贴图，可调整皮肤贴图强度|Texture applied. Adjust Skin Blend as needed.
提取失败，请更换照片|Extraction failed. Try another photo.
颜色| color
移除|Remove
图片不能超过|Maximum image size
图片无法读取|Cannot read image
删除|Delete
已载入|Loaded
无法读取预设|Cannot load preset
删除本机预设|Delete local preset
已删除预设|Preset deleted
请先输入预设名称|Enter a preset name first
覆盖已有预设|Overwrite preset
已保存到本机|Saved locally
无法保存，请检查浏览器存储权限和剩余空间|Cannot save. Check storage permissions and free space.
当前浏览器无法读取本地预设|Local presets unavailable in this browser
鼻根（两眼之间的凹处）|Nose root between the eyes
鼻尖|Nose tip
鼻底与上唇交界|Base of nose above upper lip
上唇最突出点|Front of upper lip
下唇最突出点|Front of lower lip
下巴最突出点|Front of chin
下巴最低点|Bottom of chin
标记正侧面轮廓|Mark Profile
撤销|Undo
应用侧脸|Apply Profile
检查标记后应用，左右朝向自动判断|Check the marks, then apply. Direction is detected automatically.
点击|Click
已取消侧脸标记|Profile canceled
轮廓点顺序或距离异常，请重新标记|Invalid profile landmarks. Please mark again.
正忙，请稍后重试|busy. Try again later.
服务暂不可用，本地结果已保留|unavailable. Local result retained.
数据不完整|data incomplete
未检测到人脸，请换一张清晰的正面照|No face detected. Try a clear front view.
检测到多张脸，请裁剪到只保留一人|Multiple faces detected. Crop to one person.
请正对镜头，保持平视|Face forward and look straight ahead.
角度过大，建议左右转头 20–45°，保持平视|Angle too steep. Try 20–45° at eye level.
请保留完整额头、脸颊和下巴|Include the forehead, cheeks and chin.
脸部太小，请使用近照或靠近镜头|Face too small. Move closer or use a close-up.
请睁眼、自然闭嘴，放松面部|Relax your face, open your eyes and close your mouth.
密集脸型数据版本不匹配|Dense model version mismatch
脸型数据版本不匹配|Model version mismatch
请选择 JPG、PNG 或 WebP 图片|Choose a JPG, PNG or WebP image
请选择 20 MB 以内的图片|Choose a photo up to 20 MB
无法读取图片，请换一张照片|Cannot read image. Try another.
脸型数据加载失败，请重试|Model load failed. Try again.
请先添加正面或斜侧面照片|Add a front or three-quarter view first.
拟合失败，请换用清晰照片|Fit failed. Try a clearer photo.
正在加载脸型模型|Loading model
脸型模型加载失败，请刷新页面|Model load failed. Reload the page.
正对镜头，自然闭嘴，保持片刻|Face forward, close your mouth and hold still.
正在采集|Calibrating
摄像头脸型|Camera Face
脸型已锁定 · 表情实时跟随|Identity locked · Live tracking
等待采集|Waiting for capture
已使用上次采集的脸型|Using last calibration
已融合本地关键点，切换无需重传|Local landmarks applied. Cached for this session.
本机分析最长边 2048 px。GMR 仅在确认后发送 252 × 252 裁剪图。|Local analysis up to 2048 px. GMR sends 252 × 252 crops only after approval.
发送 |Send 
 张 252×252 人脸裁剪图到本应用服务器进行一次推理。应用仅在内存中处理，不保存照片。摄像头视频和手工标记的正侧面图不会发送。| face crop(s) at 252×252 to this app’s server for inference. Processing is in memory. Photos are not saved. Camera video and manually marked profiles stay local.
仅使用本人或经授权的照片。取消可继续使用本地拟合。|Use only your own or authorized photos. Cancel to continue locally.
正在计算 GMR 脸型|Running GMR
参考脸型|Reference Face
等待参考照片|Waiting for photos
请先移除正侧面标记，或清空全部|Remove marked profiles first, or clear all.
正面|Front
移除第|Remove photo
已拟合|Fitted
已联合拟合|Combined
建议补充一张正面照，帮助确定脸宽和眼距|Add a front view for face width and eye spacing.
有照片表情明显，已降低相关区域的权重|Expressive regions received lower weights.
已应用共同脸型。点击缩略图可移除并重新拟合。|Views combined. Click a thumbnail to remove and refit.
最多|Maximum
本次还可添加|You can add
请重新选择|Choose again
正在加载本地拟合模型|Loading local model
正在分析第|Analyzing
重复照片，已跳过|Duplicate skipped
正侧面可使用标记入口|Use Mark Profile for side views
微笑|Smile
表情强度|Expression Gain
平滑度|Smoothing
转头幅度|Rotation Gain
已加载 · 表情取决于模型绑定|Loaded · Expressions depend on rig
正在解析模型|Reading model
导入失败，请检查模型格式和内嵌资源|Import failed. Check format and embedded assets.
模拟信号|Simulation
保留已采集的脸型，开启摄像头可继续跟随|Calibration retained. Start the camera to resume.
请开启摄像头后采集脸型|Start camera to calibrate
开启并重新采集|Start & Recalibrate
正在初始化面捕|Starting tracker
摄像头已断开|Camera disconnected
关闭摄像头|Stop Camera
请保持脸部在画面中央|Keep your face centered
面捕初始化失败，请使用新版 Chrome 和 HTTPS 或 localhost|Tracking failed. Use a recent Chrome version on HTTPS or localhost.
请检查摄像头、权限及|Check camera, permissions and
连接|connection
面捕初始化失败，请使用新版|Tracking failed. Update
追踪中|Tracking
寻找人脸|Looking for a face
静态|Static
追踪中断，请重新开启|Tracking interrupted. Restart camera.
张|photos
，|, 
。|. 
？|?
`
const dict=new Map(words.trim().split('\n').filter(line=>line.includes('|')&&!line.startsWith('|')).map(line=>line.split('|')))
const match=new RegExp([...dict.keys()].sort((a,b)=>b.length-a.length).map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g')
let english=false
try{english=localStorage.getItem('mimic-language')==='en'}catch{}
export function tr(s){
 if(!english)return s
 if(s.startsWith('摄像头模式会采集'))return 'Calibrate with nine frames while looking straight ahead. Live expressions work with built-in and reference heads. Add 1–5 authorized views of one person. Start with a front view, then add left and right 20–45° views or mark a 90° profile. Click a thumbnail to compare, or × to remove it. Reloading clears photos.\n\nDrag to rotate, scroll or pinch to zoom, and right-drag to pan. W toggles wireframe. Comparison freezes the model but keeps the camera running. Stop Camera ends capture.\n\nUse Expression for manual tongue controls. Imported VRM or GLB files need embedded assets and VRM or ARKit expressions. Unmapped avatars only rotate.'
 return s.replace(match,k=>dict.get(k))
}
export function translate(){
 const originals=new WeakMap(),button=document.getElementById('lang')
 function update(node){
  if(node.nodeType===3){
   if(!/[一-龥]/.test(node.data)&&!originals.has(node))return
   if(node.parentElement?.closest('script,style,#lang,#list .row button:first-child'))return
   const old=originals.get(node)
   const raw=old&&node.data===old.en?old.raw:node.data
   if(!/[一-龥]/.test(raw))return
   const en=tr(raw)
   if(node.data!==en){originals.set(node,{raw,en});node.data=en}
   return
  }
  if(node.nodeType!==1)return
  for(const key of ['title','placeholder','aria-label','alt']){
   if(!node.hasAttribute(key))continue
   const a=node.getAttributeNode(key)
   const old=originals.get(a)
   const raw=old&&old.en===a.value?old.raw:a.value
   const en=tr(raw)
   if(en!==a.value){originals.set(a,{raw,en});a.value=en}
  }
  for(const child of node.childNodes)update(child)
 }
 function apply(){
  document.documentElement.lang=english?'en':'zh-CN'
  document.title=english?'Mimic · Capture Studio':'Mimic · 面捕工作室'
  button.textContent=english?'中文':'EN'
  update(document.body)
 }
 button.onclick=()=>{english=!english;try{localStorage.setItem('mimic-language',english?'en':'zh')}catch{}apply()}
 apply()
 new MutationObserver(records=>{
  for(const r of records){
   if(r.type==='characterData')update(r.target)
   else for(const node of r.addedNodes)update(node)
  }
 }).observe(document.body,{childList:true,subtree:true,characterData:true})
}
