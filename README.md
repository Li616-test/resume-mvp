# Resume API MVP

一个可以本地运行、接入真实 OpenAI 兼容接口的最小简历优化项目。

## 启动

```bash
npm run dev
```

然后打开：

```text
http://localhost:5173
```

如果 5173 已被旧项目占用，可以改用：

```bash
$env:PORT=5174; npm run dev
```

然后打开：

```text
http://localhost:5174
```

## 桌面版

本项目也可以打包成 Windows 桌面版。打包后会生成一个文件夹版应用和一个 zip：

```bash
npm run pack:win
```

生成位置：

```text
release/Resume API MVP-win
release/Resume API MVP-win.zip
```

分享给朋友时，发送 `release/Resume API MVP-win.zip`。朋友解压后双击：

```text
Resume API MVP.exe
```

桌面版仍然是本地运行，API Key 由用户自己填写，不会写死在程序里。

## API 填写

- DeepSeek：`https://api.deepseek.com`，模型可填 `deepseek-chat`
- 通义千问 / Qwen：`https://dashscope.aliyuncs.com/compatible-mode/v1`，模型可填 `qwen-plus`
- Kimi：`https://api.moonshot.cn/v1`，模型可填 `moonshot-v1-8k`
- OpenAI 兼容接口：填写服务商提供的 `base_url`、`api_key` 和 `model`

API Key 不写在代码里，也不保存在后端或浏览器本地存储。当前版本只保留在页面输入框中，刷新或关闭后需要重新填写；测试连接和生成时会随请求发送给本地后端，用于调用你选择的模型接口。

## 完整流程测试

1. 进入页面后填写 API 信息。
2. 点击“测试连接”，看到连接成功后进入主界面。
3. 粘贴个人简历；岗位 JD 为选填，也可以上传 txt、md、csv、json、html、PDF、docx、图片文件提取文本。
4. 点击“生成优化结果”。
5. 查看最终推荐简历、风险提醒、修改说明、需要确认内容和折叠的后台分析过程。

图片和扫描件 PDF 会在本地先做 OCR，再把提取出的文字填入输入框。OCR 结果可能有识别误差，生成前建议人工扫一眼文本。

当前 AI 生成会按 JD 是否填写自动判断：

- 填写 JD：Stage 1 解析 JD，Stage 2 做岗位匹配简历优化，Stage 3 做真实性复审。
- 不填写 JD：跳过 Stage 1，Stage 2B 做通用简历优化，Stage 3 只做真实性复审。

当前版本暂不做 match_score。
