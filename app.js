const providerSelect = document.querySelector("#providerSelect");
const baseUrlInput = document.querySelector("#baseUrlInput");
const apiKeyInput = document.querySelector("#apiKeyInput");
const modelInput = document.querySelector("#modelInput");
const settingsForm = document.querySelector("#settingsForm");
const settingsMessage = document.querySelector("#settingsMessage");
const testButton = document.querySelector("#testButton");
const enterButton = document.querySelector("#enterButton");
const settingsView = document.querySelector("#settingsView");
const appShell = document.querySelector("#appShell");
const backToSettingsButton = document.querySelector("#backToSettingsButton");
const jdInput = document.querySelector("#jdInput");
const resumeInput = document.querySelector("#resumeInput");
const jdFileInput = document.querySelector("#jdFileInput");
const resumeFileInput = document.querySelector("#resumeFileInput");
const jdFileStatus = document.querySelector("#jdFileStatus");
const resumeFileStatus = document.querySelector("#resumeFileStatus");
const jdMaterialState = document.querySelector("#jdMaterialState");
const resumeMaterialState = document.querySelector("#resumeMaterialState");
const jdUploadButton = document.querySelector("#jdUploadButton");
const resumeUploadButton = document.querySelector("#resumeUploadButton");
const generateButton = document.querySelector("#generateButton");
const mainMessage = document.querySelector("#mainMessage");
const resultStatus = document.querySelector("#resultStatus");
const emptyState = document.querySelector("#emptyState");
const loadingState = document.querySelector("#loadingState");
const loadingText = document.querySelector("#loadingText");
const resultContent = document.querySelector("#resultContent");
const resultSummary = document.querySelector("#resultSummary");
const deliveryRiskPanel = document.querySelector("#deliveryRiskPanel");
const riskSectionTitle = document.querySelector("#riskSectionTitle");
const jdAnalysisLink = document.querySelector("#jdAnalysisLink");
const keyChangeList = document.querySelector("#keyChangeList");
const allChangeList = document.querySelector("#allChangeList");
const toggleChangeButton = document.querySelector("#toggleChangeButton");
const confirmationPanel = document.querySelector("#confirmationPanel");
const allConfirmationPanel = document.querySelector("#allConfirmationPanel");
const toggleConfirmationButton = document.querySelector("#toggleConfirmationButton");
const jdAnalysisPanel = document.querySelector("#jdAnalysisPanel");
const optimizedResume = document.querySelector("#optimizedResume");
const saferResume = document.querySelector("#saferResume");
const changeList = document.querySelector("#changeList");
const preliminaryRiskList = document.querySelector("#preliminaryRiskList");
const reviewPanel = document.querySelector("#reviewPanel");
const copyResumeButton = document.querySelector("#copyResumeButton");
const copySaferResumeButton = document.querySelector("#copySaferResumeButton");
const openResumeModalButton = document.querySelector("#openResumeModalButton");
const modalOverlay = document.querySelector("#modalOverlay");
const modalTitle = document.querySelector("#modalTitle");
const modalBody = document.querySelector("#modalBody");
const modalCloseButton = document.querySelector("#modalCloseButton");

const providerDefaults = {
  openai: {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4.1-mini"
  },
  deepseek: {
    baseUrl: "https://api.deepseek.com",
    model: "deepseek-chat"
  },
  qwen: {
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-plus"
  },
  kimi: {
    baseUrl: "https://api.moonshot.cn/v1",
    model: "moonshot-v1-8k"
  },
  custom: {
    baseUrl: "",
    model: ""
  }
};

const sample = {
  jd: `岗位：增长数据产品经理
职责：
1. 负责用户增长相关数据产品规划，沉淀指标体系、分析看板和实验评估流程。
2. 与运营、研发、算法团队协作，定位转化漏斗问题并推动优化。
3. 梳理业务需求，输出 PRD、埋点方案和数据验收标准。

要求：
1. 3 年以上数据产品或增长产品经验。
2. 熟悉 SQL、A/B 实验、漏斗分析、留存分析。
3. 能将复杂数据结论转化为清晰的业务行动建议。
4. 有跨团队项目推进经验。`,
  resume: `张某｜产品经理

工作经历：
某互联网公司｜产品经理｜2021.07-至今
- 负责运营后台和数据报表模块，和研发、测试、运营配合完成需求上线。
- 参与活动页面配置、用户标签筛选、活动效果数据查看等功能设计。
- 输出需求文档、原型和验收用例，跟进排期、上线和问题修复。
- 使用 SQL 查询活动数据，支持运营复盘。

项目经历：
活动效果分析看板
- 梳理活动创建、投放、转化、复购等数据口径。
- 推动研发接入埋点，支持运营查看活动表现。
- 上线后运营复盘效率提升，但具体指标未整理。

技能：
Axure、Figma、SQL、Excel、数据看板、需求分析、项目推进`
};

let latestResult = null;

function setMessage(element, text, type = "") {
  element.textContent = text;
  element.className = `form-message ${type}`.trim();
}

function setUploadStatus(element, text, type = "") {
  element.textContent = text;
  element.className = `upload-status ${type}`.trim();
}

function updateMaterialStates() {
  const jdChars = jdInput.value.trim().length;
  const resumeChars = resumeInput.value.trim().length;
  jdMaterialState.textContent = jdChars ? `已填写 · 约 ${jdChars} 字` : "未填写";
  resumeMaterialState.textContent = resumeChars
    ? `已填写 · 约 ${resumeChars} 字`
    : "未填写";
  jdMaterialState.classList.toggle("ready", Boolean(jdChars));
  resumeMaterialState.classList.toggle("ready", Boolean(resumeChars));
  jdUploadButton.textContent = jdChars ? "重新上传" : "点击上传";
  resumeUploadButton.textContent = resumeChars ? "重新上传" : "点击上传";
}

function getApiConfig() {
  return {
    provider: providerSelect.value,
    baseUrl: baseUrlInput.value.trim(),
    apiKey: apiKeyInput.value.trim(),
    model: modelInput.value.trim()
  };
}

function getPersistableApiConfig() {
  const config = getApiConfig();
  return {
    provider: config.provider,
    baseUrl: config.baseUrl,
    model: config.model
  };
}

function saveApiConfig() {
  sessionStorage.setItem("resume_api_config", JSON.stringify(getPersistableApiConfig()));
}

function loadApiConfig() {
  const saved = sessionStorage.getItem("resume_api_config");

  if (saved) {
    try {
      const config = JSON.parse(saved);
      providerSelect.value = config.provider || "openai";
      baseUrlInput.value = config.baseUrl || "";
      apiKeyInput.value = "";
      modelInput.value = config.model || "";
      sessionStorage.setItem(
        "resume_api_config",
        JSON.stringify({
          provider: providerSelect.value,
          baseUrl: baseUrlInput.value,
          model: modelInput.value
        })
      );
      return;
    } catch (error) {
      sessionStorage.removeItem("resume_api_config");
    }
  }

  applyProviderDefaults("openai");
}

function applyProviderDefaults(provider) {
  const defaults = providerDefaults[provider] || providerDefaults.custom;
  baseUrlInput.value = defaults.baseUrl;
  modelInput.value = defaults.model;
}

function validateSettings() {
  const config = getApiConfig();

  if (!config.baseUrl || !config.apiKey || !config.model) {
    setMessage(settingsMessage, "请填写 API Base URL、API Key 和模型名称。", "error");
    return null;
  }

  if (!/^https?:\/\//i.test(config.baseUrl)) {
    setMessage(settingsMessage, "API Base URL 需要以 http:// 或 https:// 开头。", "error");
    return null;
  }

  return config;
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const data = await response.json();

  if (!response.ok || data.ok === false) {
    throw new Error(data.error || "请求失败");
  }

  return data;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      resolve(dataUrl.split(",")[1] || "");
    };
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsDataURL(file);
  });
}

function appendExtractedText(textarea, text) {
  const block = text.trim();
  textarea.value = textarea.value.trim()
    ? `${textarea.value.trimEnd()}\n\n${block}`
    : block;
}

async function uploadFileToTextarea(fileInput, textarea, statusElement, label) {
  const files = Array.from(fileInput.files || []);
  if (!files.length) {
    return;
  }

  textarea.value = "";
  updateMaterialStates();

  setUploadStatus(
    statusElement,
    `正在解析 ${files.length} 个文件，PDF 和图片可能需要更久...`
  );

  let successCount = 0;
  let totalChars = 0;
  const failed = [];

  try {
    for (const [index, file] of files.entries()) {
      setUploadStatus(
        statusElement,
        `正在解析 ${index + 1}/${files.length}：${file.name}`
      );

      try {
        const base64 = await readFileAsBase64(file);
        const data = await postJson("/api/extract-file", {
          fileName: file.name,
          mimeType: file.type,
          data: base64
        });

        appendExtractedText(textarea, data.text);
        updateMaterialStates();
        successCount += 1;
        totalChars += data.text.length;
      } catch (error) {
        failed.push(`${file.name}：${error.message}`);
      }
    }

    if (successCount) {
      const failedText = failed.length ? `；${failed.length} 个失败` : "";
      setUploadStatus(
        statusElement,
        `${label}已追加 ${successCount} 个文件，共 ${totalChars} 个字符${failedText}。`,
        failed.length ? "error" : "success"
      );
    } else {
      setUploadStatus(statusElement, failed.join("；") || "文件解析失败", "error");
    }
  } finally {
    fileInput.value = "";
  }
}

async function testConnection() {
  const apiConfig = validateSettings();
  if (!apiConfig) {
    return;
  }

  saveApiConfig();
  testButton.disabled = true;
  enterButton.disabled = true;
  setMessage(settingsMessage, `正在测试模型（${apiConfig.model}）连接...`);

  try {
    const data = await postJson("/api/test-connection", { apiConfig });
    setMessage(settingsMessage, data.message || "连接成功。", "success");
  } catch (error) {
    setMessage(settingsMessage, error.message, "error");
  } finally {
    testButton.disabled = false;
    enterButton.disabled = false;
  }
}

function enterMainView() {
  const apiConfig = validateSettings();
  if (!apiConfig) {
    return;
  }

  saveApiConfig();
  settingsView.classList.add("hidden");
  appShell.classList.remove("hidden");
  updateMaterialStates();
}

function showLoading(apiConfig) {
  resultStatus.textContent = "生成中";
  loadingText.textContent = "正在调用模型，请不要关闭界面。";
  emptyState.classList.add("hidden");
  resultContent.classList.add("hidden");
  loadingState.classList.remove("hidden");
}

function createTagList(items) {
  const list = document.createElement("div");
  list.className = "tag-list";
  (items || []).forEach((text) => {
    const tag = document.createElement("span");
    tag.textContent = text;
    list.appendChild(tag);
  });
  return list;
}

function createTextList(items, className = "risk-list") {
  const list = document.createElement("ul");
  list.className = className;
  (items || []).forEach((text) => {
    const item = document.createElement("li");
    item.textContent = text;
    list.appendChild(item);
  });
  return list;
}

function getDeliveryRiskNotes(notes = []) {
  const pattern =
    /严重不匹配|岗位.*不匹配|不匹配.*岗位|缺少核心经验|缺乏核心经验|核心经验不足|建议重新评估投递方向|重新评估投递方向|投递方向|不建议直接投递|谨慎投递/;
  return notes.filter((note) => pattern.test(String(note || "")));
}

function isGeneralMode(result = latestResult) {
  return result?.mode === "general";
}

function createDeliveryRiskNotice(notes) {
  const section = document.createElement("div");
  section.className = "delivery-risk-notice";

  const heading = document.createElement("h4");
  heading.textContent = "投递风险提醒";

  const description = document.createElement("p");
  description.textContent =
    "这些提醒表示当前简历和岗位之间可能存在较大差距，建议先确认投递方向或补充真实经历后再使用。";

  section.append(heading, description, createTextList(notes, "delivery-risk-list"));
  return section;
}

function setExpandButtonLabel(button, label, icon) {
  const labelNode = button.querySelector(".expand-label");
  const iconNode = button.querySelector(".expand-icon");
  if (labelNode) {
    labelNode.textContent = label;
  }
  if (iconNode) {
    iconNode.textContent = icon;
  }
}

function createPreBlock(text) {
  const pre = document.createElement("pre");
  pre.className = "modal-pre";
  pre.textContent = text || "暂无内容。";
  return pre;
}

function openModal(title, contentNode) {
  modalTitle.textContent = title;
  modalBody.innerHTML = "";
  modalBody.appendChild(contentNode);
  modalOverlay.classList.remove("hidden");
  document.body.classList.add("modal-open");
}

function closeModal() {
  modalOverlay.classList.add("hidden");
  modalBody.innerHTML = "";
  document.body.classList.remove("modal-open");
}

function createEmptyMessage(text) {
  const message = document.createElement("p");
  message.className = "empty-inline";
  message.textContent = text;
  return message;
}

function createPromptCard(title, description) {
  const card = document.createElement("div");
  card.className = "prompt-card";
  const heading = document.createElement("strong");
  heading.textContent = title;
  const text = document.createElement("p");
  text.textContent = description;
  card.append(heading, text);
  return card;
}

function isPriorityRisk(note) {
  return /严重不匹配|缺少核心经验|缺乏核心经验|核心经验不足|需要补充事实|缺少.*依据|无依据|重新评估投递方向|投递方向|不建议直接投递|谨慎投递/.test(
    String(note || "")
  );
}

function createRiskNoteList(notes) {
  const list = document.createElement("ul");
  list.className = "risk-list priority-risk-list";

  notes.forEach((note) => {
    const item = document.createElement("li");
    item.textContent = note;
    if (isPriorityRisk(note)) {
      item.classList.add("is-highlight");
    }
    list.appendChild(item);
  });

  return list;
}

function getConfirmationItems(stage2 = {}, stage3 = {}) {
  const items = [];

  (stage2.needs_user_confirmation || []).forEach((note) => {
    items.push({
      expression: note,
      reason: "这项内容需要用户补充或确认后，才适合写进简历。",
      action: "需要补充事实"
    });
  });

  (stage3.unsupported_claims || []).forEach((item) => {
    items.push({
      expression: item.claim || "",
      reason: item.reason || item.source_check || "",
      action: item.user_action || "需要补充事实"
    });
  });

  (stage3.exaggeration_risks || []).forEach((item) => {
    items.push({
      expression: item.expression || "",
      reason: item.reason || item.risk_type || "",
      action: item.user_action || "需要补充事实"
    });
  });

  return items.filter((item) => item.expression || item.reason);
}

function renderResultSummary(stage2, stage3, mode = "jd_match") {
  const generalMode = mode === "general";
  const riskCount =
    (stage3.unsupported_claims || []).length +
    (stage3.exaggeration_risks || []).length;
  const confirmationCount =
    (stage2.needs_user_confirmation || []).length +
    (stage3.final_risk_notes || []).length;
  const changeCount = (stage2.change_explanation || []).length;
  const readabilityCount = (stage3.hr_readability_notes || []).length;
  const stats = [
    ["生成状态", "已完成", "status"],
    ["风险点数量", `${riskCount} 个`, "risk"],
    ["需要确认数量", `${confirmationCount} 个`, "confirm"],
    ["修改说明数量", `${changeCount} 条`, "change"],
    ["可读性提醒数量", `${readabilityCount} 条`, "readable"]
  ];

  resultSummary.innerHTML = "";

  const heading = document.createElement("div");
  heading.className = "summary-heading";
  const title = document.createElement("h3");
  title.textContent = generalMode ? "通用简历优化结果" : "简历优化结果";
  const text = document.createElement("p");
  text.textContent = riskCount
    ? `已生成复审后简历，并发现 ${riskCount} 个需要重点查看的风险点。`
    : generalMode
      ? "已生成通用优化后的复审简历，暂未发现明显真实性风险。"
      : "已生成复审后简历，暂未发现明显风险点。";
  heading.append(title, text);

  const grid = document.createElement("div");
  grid.className = "summary-stat-grid";
  stats.forEach(([label, value, type]) => {
    const card = document.createElement("article");
    card.className = `summary-stat summary-stat-${type}`;
    const small = document.createElement("span");
    small.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = value;
    card.append(small, strong);
    grid.appendChild(card);
  });

  resultSummary.append(heading, grid);
}

function renderDeliveryRisks(stage3, mode = "jd_match") {
  const generalMode = mode === "general";
  const notes = stage3.final_risk_notes || [];
  deliveryRiskPanel.innerHTML = "";
  riskSectionTitle.textContent = generalMode ? "真实性风险提醒" : "投递风险提醒";

  if (!notes.length) {
    deliveryRiskPanel.appendChild(
      createEmptyMessage(
        generalMode
          ? "暂未发现需要优先处理的真实性风险。"
          : "暂未发现需要优先处理的投递风险。"
      )
    );
    return;
  }

  deliveryRiskPanel.appendChild(
    createPromptCard(
      generalMode
        ? `共 ${notes.length} 条真实性风险提醒`
        : `共 ${notes.length} 条投递风险提醒`,
      generalMode
        ? "用于判断是否需要补充事实、降级表达或删除依据不足的内容。点击查看完整提醒。"
        : "用于判断是否需要补充事实、调整表达或重新确认投递方向。点击查看完整提醒。"
    )
  );

  const button = document.createElement("button");
  button.className = "expand-circle-button";
  button.type = "button";
  button.innerHTML = `<span class="expand-label">查看全部（共 ${notes.length} 条）</span><span class="expand-icon" aria-hidden="true">↗</span>`;
  button.addEventListener("click", () => {
    openModal(generalMode ? "真实性风险提醒" : "投递风险提醒", createRiskNoteList(notes));
  });
  deliveryRiskPanel.appendChild(button);
}

function renderConfirmationItems(stage2, stage3) {
  const items = getConfirmationItems(stage2, stage3);
  confirmationPanel.innerHTML = "";
  allConfirmationPanel.innerHTML = "";
  allConfirmationPanel.classList.add("hidden");
  toggleConfirmationButton.classList.add("hidden");
  toggleConfirmationButton.dataset.expanded = "false";
  setExpandButtonLabel(toggleConfirmationButton, "查看全部", "↗");

  if (!items.length) {
    confirmationPanel.appendChild(
      createEmptyMessage("暂未发现需要用户额外确认的内容。")
    );
    return;
  }

  confirmationPanel.appendChild(
    createPromptCard(
      `共 ${items.length} 条需要确认`,
      "包含需补充事实、需降级或需删除的表达。点击查看完整列表和建议动作。"
    )
  );
  setExpandButtonLabel(toggleConfirmationButton, `查看全部（共 ${items.length} 条）`, "↗");
  toggleConfirmationButton.classList.remove("hidden");
}

function createObjectCard(item, fields) {
  const card = document.createElement("article");
  card.className = "change-card";
  const dl = document.createElement("dl");

  fields.forEach(([key, label]) => {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = item?.[key] || "";
    dl.append(dt, dd);
  });

  card.appendChild(dl);
  return card;
}

function renderJdAnalysis(stage1) {
  jdAnalysisPanel.innerHTML = "";
  if (!stage1) {
    jdAnalysisPanel.appendChild(createEmptyMessage("当前为通用简历优化，没有进行 JD 解析。"));
    return;
  }

  const summary = document.createElement("p");
  summary.className = "section-text";
  summary.textContent = stage1.jd_summary;
  jdAnalysisPanel.appendChild(summary);

  jdAnalysisPanel.appendChild(createSubsection("岗位职责", createTextList(stage1.responsibilities)));
  jdAnalysisPanel.appendChild(
    createCardList("核心要求", stage1.core_requirements, [
      ["requirement", "要求"],
      ["importance", "重要性"],
      ["evidence_in_jd", "JD 依据"]
    ])
  );
  jdAnalysisPanel.appendChild(createSubsection("关键词", createTagList(stage1.keywords)));
  jdAnalysisPanel.appendChild(createSubsection("加分项", createTextList(stage1.bonus_items)));
  jdAnalysisPanel.appendChild(
    createCardList("高风险要求", stage1.high_risk_requirements, [
      ["requirement", "要求"],
      ["risk_reason", "风险原因"],
      ["verification_needed", "需确认"]
    ])
  );
  jdAnalysisPanel.appendChild(
    createSubsection("后续优化重点", createTextList(stage1.candidate_focus))
  );
}

function createSubsection(title, contentNode) {
  const section = document.createElement("div");
  section.className = "mini-section";
  const heading = document.createElement("h4");
  heading.textContent = title;
  section.append(heading, contentNode);
  return section;
}

function createCardList(title, items, fields) {
  const wrap = document.createElement("div");
  wrap.className = "mini-section";
  const heading = document.createElement("h4");
  heading.textContent = title;
  const list = document.createElement("div");
  list.className = "change-list";
  (items || []).forEach((item) => {
    list.appendChild(createObjectCard(item, fields));
  });
  wrap.append(heading, list);
  return wrap;
}

function renderStage2(stage2, mode = "jd_match") {
  const generalMode = mode === "general";
  optimizedResume.textContent = stage2.optimized_resume || "";

  const changes = stage2.change_explanation || [];
  keyChangeList.innerHTML = "";
  allChangeList.innerHTML = "";
  allChangeList.classList.add("hidden");
  toggleChangeButton.classList.add("hidden");
  setExpandButtonLabel(toggleChangeButton, "查看全部", "↗");
  toggleChangeButton.dataset.expanded = "false";

  if (!changes.length) {
    keyChangeList.appendChild(createEmptyMessage("暂无明确修改说明。"));
  } else {
    keyChangeList.appendChild(
      createPromptCard(
        `共 ${changes.length} 条修改说明`,
        generalMode
          ? "包含原表达、优化后表达、修改原因、通用优化依据和原简历依据。点击查看完整列表。"
          : "包含原表达、优化后表达、修改原因和原简历依据。点击查看完整列表。"
      )
    );
    setExpandButtonLabel(toggleChangeButton, `查看全部（共 ${changes.length} 条）`, "↗");
    toggleChangeButton.classList.remove("hidden");
  }

  changeList.innerHTML = "";
  changes.forEach((item) => {
    changeList.appendChild(
      createObjectCard(item, [
        ["original", "原表达"],
        ["optimized", "优化后"],
        ["reason", "原因"],
        ["jd_basis", generalMode ? "通用优化依据" : "JD 依据"],
        ["source_in_original_resume", "原简历依据"]
      ])
    );
  });

  preliminaryRiskList.innerHTML = "";
  stage2.preliminary_risk_notes.forEach((note) => {
    const item = document.createElement("li");
    item.textContent = note;
    preliminaryRiskList.appendChild(item);
  });
  stage2.needs_user_confirmation.forEach((note) => {
    const item = document.createElement("li");
    item.textContent = `需确认：${note}`;
    preliminaryRiskList.appendChild(item);
  });
}

function renderStage3(stage3) {
  saferResume.textContent = stage3.safer_resume || "";
  reviewPanel.innerHTML = "";

  const conclusion = document.createElement("p");
  conclusion.className = "section-text";
  conclusion.textContent = stage3.overall_conclusion;
  reviewPanel.appendChild(createSubsection("总体结论", conclusion));
  reviewPanel.appendChild(
    createCardList("缺少依据的表述", stage3.unsupported_claims, [
      ["claim", "表述"],
      ["reason", "原因"],
      ["source_check", "原简历核对"],
      ["evidence_level", "依据等级"],
      ["user_action", "用户动作"]
    ])
  );
  reviewPanel.appendChild(
    createCardList("夸大风险", stage3.exaggeration_risks, [
      ["expression", "表达"],
      ["risk_type", "风险类型"],
      ["reason", "原因"],
      ["evidence_level", "依据等级"],
      ["user_action", "用户动作"]
    ])
  );
  reviewPanel.appendChild(
    createCardList("建议降级或删除", stage3.suggested_downgrades_or_deletions, [
      ["current_expression", "当前表达"],
      ["suggested_expression", "建议表达"],
      ["reason", "原因"]
    ])
  );
  reviewPanel.appendChild(
    createSubsection("最终风险提醒", createTextList(stage3.final_risk_notes))
  );
  reviewPanel.appendChild(
    createCardList("HR 可读性检查", stage3.hr_readability_notes, [
      ["expression", "表达"],
      ["problem", "问题"],
      ["suggestion", "建议"]
    ])
  );
}

function showResult(result) {
  latestResult = result;
  const mode = result.mode || "jd_match";
  resultStatus.textContent = "已生成";
  loadingState.classList.add("hidden");
  emptyState.classList.add("hidden");
  resultContent.classList.remove("hidden");
  jdAnalysisLink.classList.toggle("hidden", mode === "general");

  renderResultSummary(result.resume_optimization, result.authenticity_review, mode);
  renderDeliveryRisks(result.authenticity_review, mode);
  renderConfirmationItems(result.resume_optimization, result.authenticity_review);
  renderJdAnalysis(result.jd_analysis);
  renderStage2(result.resume_optimization, mode);
  renderStage3(result.authenticity_review);
}

function toggleAllChanges() {
  const changes = latestResult?.resume_optimization?.change_explanation || [];
  const generalMode = isGeneralMode();
  const wrap = document.createElement("div");
  wrap.className = "modal-card-list";
  if (!changes.length) {
    wrap.appendChild(createEmptyMessage("暂无明确修改说明。"));
  } else {
    changes.forEach((item) => {
      wrap.appendChild(
        createObjectCard(item, [
          ["original", "原表达"],
          ["optimized", "优化后"],
          ["reason", "原因"],
          ["jd_basis", generalMode ? "通用优化依据" : "JD 依据"],
          ["source_in_original_resume", "原简历依据"]
        ])
      );
    });
  }
  openModal("完整修改说明", wrap);
}

function toggleAllConfirmations() {
  const items = getConfirmationItems(
    latestResult?.resume_optimization || {},
    latestResult?.authenticity_review || {}
  );
  const wrap = document.createElement("div");
  wrap.className = "modal-card-list";
  if (!items.length) {
    wrap.appendChild(createEmptyMessage("暂未发现需要用户额外确认的内容。"));
  } else {
    items.forEach((item) => {
      wrap.appendChild(
        createObjectCard(item, [
          ["expression", "内容"],
          ["reason", "原因"],
          ["action", "建议"]
        ])
      );
    });
  }
  openModal("需要确认的内容", wrap);
}

function openAnalysisModal(type) {
  const map = {
    jd: ["完整 JD 分析", jdAnalysisPanel],
    firstResume: ["第一版优化结果", optimizedResume],
    changes: ["完整修改说明", changeList],
    review: ["完整复审详情", reviewPanel],
    preliminary: ["初步风险和待确认项", preliminaryRiskList]
  };
  const [title, source] = map[type] || [];
  if (!title || !source) {
    return;
  }
  openModal(title, source.cloneNode(true));
}

async function generateResume() {
  const apiConfig = validateSettings();
  if (!apiConfig) {
    settingsView.classList.remove("hidden");
    appShell.classList.add("hidden");
    return;
  }

  const jd = jdInput.value.trim();
  const resume = resumeInput.value.trim();

  if (!resume) {
    setMessage(mainMessage, "请先填写或上传个人简历。岗位信息可以不填。", "error");
    return;
  }

  saveApiConfig();
  generateButton.disabled = true;
  setMessage(mainMessage, "正在调用模型，请不要关闭界面。");
  showLoading(apiConfig);

  try {
    const data = await postJson("/api/generate-resume", {
      apiConfig,
      jd,
      resume
    });
    showResult(data.result);
    setMessage(mainMessage, "生成完成。", "success");
  } catch (error) {
    resultStatus.textContent = "失败";
    loadingState.classList.add("hidden");
    emptyState.classList.remove("hidden");
    setMessage(mainMessage, error.message, "error");
  } finally {
    generateButton.disabled = false;
  }
}

async function copyText(text, messageElement) {
  if (!text) {
    return;
  }

  await navigator.clipboard.writeText(text);
  setMessage(messageElement, "已复制到剪贴板。", "success");
}

providerSelect.addEventListener("change", () => {
  applyProviderDefaults(providerSelect.value);
  setMessage(settingsMessage, "");
});

testButton.addEventListener("click", testConnection);

settingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  enterMainView();
});

backToSettingsButton.addEventListener("click", () => {
  settingsView.classList.remove("hidden");
  appShell.classList.add("hidden");
});

jdFileInput.addEventListener("change", () => {
  uploadFileToTextarea(jdFileInput, jdInput, jdFileStatus, "岗位信息 ");
});

resumeFileInput.addEventListener("change", () => {
  uploadFileToTextarea(resumeFileInput, resumeInput, resumeFileStatus, "个人简历 ");
});

document.querySelectorAll("[data-focus-target]").forEach((button) => {
  button.addEventListener("click", () => {
    const target = document.querySelector(`#${button.dataset.focusTarget}`);
    if (target) {
      target.focus();
      target.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  });
});

document.querySelectorAll("[data-input-modal]").forEach((button) => {
  button.addEventListener("click", () => {
    const target = document.querySelector(`#${button.dataset.inputModal}`);
    openModal(button.dataset.modalTitle || "输入内容", createPreBlock(target?.value || ""));
  });
});

document.querySelectorAll("[data-analysis-modal]").forEach((button) => {
  button.addEventListener("click", () => {
    openAnalysisModal(button.dataset.analysisModal);
  });
});

modalCloseButton.addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (event) => {
  if (event.target === modalOverlay) {
    closeModal();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modalOverlay.classList.contains("hidden")) {
    closeModal();
  }
});

jdInput.addEventListener("input", updateMaterialStates);
resumeInput.addEventListener("input", updateMaterialStates);

generateButton.addEventListener("click", generateResume);

toggleChangeButton.addEventListener("click", toggleAllChanges);
toggleConfirmationButton.addEventListener("click", toggleAllConfirmations);

openResumeModalButton.addEventListener("click", () => {
  openModal("最终推荐简历", createPreBlock(latestResult?.authenticity_review?.safer_resume || ""));
});

copyResumeButton.addEventListener("click", () => {
  copyText(latestResult?.resume_optimization?.optimized_resume, mainMessage);
});

copySaferResumeButton.addEventListener("click", () => {
  copyText(latestResult?.authenticity_review?.safer_resume, mainMessage);
});

loadApiConfig();
updateMaterialStates();
