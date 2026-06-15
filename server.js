const http = require("http");
const fs = require("fs");
const path = require("path");
const { createCanvas } = require("@napi-rs/canvas");
const mammoth = require("mammoth");
const pdfParse = require("pdf-parse");
const { recognize } = require("tesseract.js");

const root = __dirname;
const maxBodyBytes = 1024 * 1024 * 15;

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8"
};

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";

    req.on("data", (chunk) => {
      raw += chunk;
      if (Buffer.byteLength(raw) > maxBodyBytes) {
        reject(new Error("请求内容过大，请上传 10MB 以内的文本类文件"));
        req.destroy();
      }
    });

    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("请求体不是合法 JSON"));
      }
    });

    req.on("error", reject);
  });
}

function normalizeBaseUrl(baseUrl) {
  const trimmed = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error("API Base URL 必须以 http:// 或 https:// 开头");
  }
  if (trimmed.endsWith("/chat/completions")) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

function validateApiConfig(apiConfig = {}) {
  const baseUrl = String(apiConfig.baseUrl || "").trim();
  const apiKey = String(apiConfig.apiKey || "").trim();
  const model = String(apiConfig.model || "").trim();

  if (!baseUrl || !apiKey || !model) {
    throw new Error("请填写 API Base URL、API Key 和模型名称");
  }

  return { baseUrl, apiKey, model };
}

async function callChatCompletions(apiConfig, messages, options = {}) {
  const config = validateApiConfig(apiConfig);
  const endpoint = normalizeBaseUrl(config.baseUrl);
  const payload = {
    model: config.model,
    messages,
    temperature: options.temperature ?? 0.2
  };

  if (options.responseFormat !== false) {
    payload.response_format = options.responseFormat || { type: "json_object" };
  }

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.apiKey}`
  };

  let response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  });

  let text = await response.text();
  let data;

  try {
    data = JSON.parse(text);
  } catch (error) {
    data = { raw: text };
  }

  if (!response.ok) {
    const detail =
      data?.error?.message || data?.message || data?.raw || response.statusText;
    const canRetryWithoutResponseFormat =
      payload.response_format &&
      response.status === 400 &&
      /response_format|json_object/i.test(String(detail));

    if (canRetryWithoutResponseFormat) {
      delete payload.response_format;
      response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload)
      });
      text = await response.text();

      try {
        data = JSON.parse(text);
      } catch (error) {
        data = { raw: text };
      }

      if (response.ok) {
        const content = data?.choices?.[0]?.message?.content;
        if (!content) {
          throw new Error("API 返回中没有 message.content");
        }
        return content;
      }
    }

    throw new Error(`API 请求失败：${response.status} ${detail}`);
  }

  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("API 返回中没有 message.content");
  }

  return content;
}

function extractJsonObject(content) {
  const trimmed = String(content || "").trim();

  try {
    return JSON.parse(trimmed);
  } catch (error) {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenced) {
      return JSON.parse(fenced[1]);
    }

    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }

    throw error;
  }
}

function requireObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} 必须是 JSON 对象`);
  }
  return value;
}

function requireString(value, label) {
  if (typeof value !== "string") {
    throw new Error(`${label} 必须是字符串`);
  }
  return value;
}

function requireStringArray(value, label) {
  if (!Array.isArray(value)) {
    throw new Error(`${label} 必须是数组`);
  }
  value.forEach((item, index) => {
    if (typeof item !== "string") {
      throw new Error(`${label}[${index}] 必须是字符串`);
    }
  });
  return value;
}

function requireObjectArray(value, label, fields) {
  if (!Array.isArray(value)) {
    throw new Error(`${label} 必须是数组`);
  }
  value.forEach((item, index) => {
    requireObject(item, `${label}[${index}]`);
    fields.forEach((field) => {
      requireString(item[field], `${label}[${index}].${field}`);
    });
  });
  return value;
}

function validateStage1(result) {
  const data = requireObject(result, "stage1");
  return {
    jd_summary: requireString(data.jd_summary, "stage1.jd_summary"),
    responsibilities: requireStringArray(
      data.responsibilities,
      "stage1.responsibilities"
    ),
    core_requirements: requireObjectArray(
      data.core_requirements,
      "stage1.core_requirements",
      ["requirement", "importance", "evidence_in_jd"]
    ),
    bonus_items: requireStringArray(data.bonus_items, "stage1.bonus_items"),
    high_risk_requirements: requireObjectArray(
      data.high_risk_requirements,
      "stage1.high_risk_requirements",
      ["requirement", "risk_reason", "verification_needed"]
    ),
    keywords: requireStringArray(data.keywords, "stage1.keywords"),
    candidate_focus: requireStringArray(
      data.candidate_focus,
      "stage1.candidate_focus"
    )
  };
}

function validateStage2(result) {
  const data = requireObject(result, "stage2");
  return {
    optimized_resume: requireString(
      data.optimized_resume,
      "stage2.optimized_resume"
    ),
    change_explanation: requireObjectArray(
      data.change_explanation,
      "stage2.change_explanation",
      ["original", "optimized", "reason", "jd_basis", "source_in_original_resume"]
    ),
    preliminary_risk_notes: requireStringArray(
      data.preliminary_risk_notes,
      "stage2.preliminary_risk_notes"
    ),
    needs_user_confirmation: requireStringArray(
      data.needs_user_confirmation,
      "stage2.needs_user_confirmation"
    )
  };
}

function validateStage3(result) {
  const data = requireObject(result, "stage3");
  return {
    overall_conclusion: requireString(
      data.overall_conclusion,
      "stage3.overall_conclusion"
    ),
    unsupported_claims: requireObjectArray(
      data.unsupported_claims,
      "stage3.unsupported_claims",
      ["claim", "reason", "source_check", "evidence_level", "user_action"]
    ),
    exaggeration_risks: requireObjectArray(
      data.exaggeration_risks,
      "stage3.exaggeration_risks",
      ["expression", "risk_type", "reason", "evidence_level", "user_action"]
    ),
    suggested_downgrades_or_deletions: requireObjectArray(
      data.suggested_downgrades_or_deletions,
      "stage3.suggested_downgrades_or_deletions",
      ["current_expression", "suggested_expression", "reason"]
    ),
    safer_resume: requireString(data.safer_resume, "stage3.safer_resume"),
    hr_readability_notes: requireObjectArray(
      data.hr_readability_notes,
      "stage3.hr_readability_notes",
      ["expression", "problem", "suggestion"]
    ).slice(0, 3),
    final_risk_notes: requireStringArray(
      data.final_risk_notes,
      "stage3.final_risk_notes"
    )
  };
}

function getCurrentDateText() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function buildStage1Messages(jd) {
  return [
    {
      role: "system",
      content:
        "你是严谨的岗位 JD 解析助手。你只分析岗位 JD，不修改简历，不评价候选人，不打分。输出必须是严格 JSON，不要 Markdown，不要解释性前后缀，不要返回 JSON 之外的解释文字。"
    },
    {
      role: "user",
      content: `请只分析下面的岗位 JD，并严格返回这个 JSON 结构：

{
  "jd_summary": "用一两句话概括这个岗位真正要解决的问题",
  "responsibilities": ["岗位职责"],
  "core_requirements": [
    {
      "requirement": "核心要求",
      "importance": "为什么重要",
      "evidence_in_jd": "JD 中对应原文或依据"
    }
  ],
  "bonus_items": ["加分项"],
  "high_risk_requirements": [
    {
      "requirement": "容易诱导简历虚构或夸大的要求",
      "risk_reason": "为什么高风险",
      "verification_needed": "候选人需要确认什么事实"
    }
  ],
  "keywords": ["关键词"],
  "candidate_focus": ["简历后续优化时应重点对齐的方向"]
}

规则：
1. 只基于 JD 内容分析。
2. 不修改简历。
3. 不做候选人匹配度评分。
4. 不编造 JD 中没有的信息。
5. 如果某个数组没有内容，返回空数组 []。
6. 不要删除字段，不要返回 null。
7. 不要输出 Markdown，不要输出 JSON 之外的解释文字。

岗位 JD：
${jd}`
    }
  ];
}

function buildStage2Messages(jdAnalysis, resume) {
  return [
    {
      role: "system",
      content:
        "你是严谨的中文简历优化助手。你只能基于原始简历中已有事实优化表达，不能虚构经历、公司、项目、数据、证书、技能、年限或教育信息。输出必须是严格 JSON，不要 Markdown，不要解释性前后缀，不要返回 JSON 之外的解释文字。"
    },
    {
      role: "user",
      content: `请根据 Stage 1 的 JD 解析结果优化原始简历，并严格返回这个 JSON 结构：

{
  "optimized_resume": "优化后的简历正文",
  "change_explanation": [
    {
      "original": "原简历中的表达",
      "optimized": "优化后的表达",
      "reason": "为什么这样改",
      "jd_basis": "对应 Stage 1 中哪个 JD 要求或关键词",
      "source_in_original_resume": "原始简历中支撑该优化的事实依据"
    }
  ],
  "preliminary_risk_notes": ["初步风险提醒"],
  "needs_user_confirmation": ["需要用户补充或确认后才能写进简历的内容"]
}

规则：
1. 只基于原始简历已有事实优化表达。
2. Stage 1 中 JD 需要但原始简历没有的内容，只能写入 preliminary_risk_notes 或 needs_user_confirmation，不能写进 optimized_resume。
3. 不能虚构经历、公司、项目、数据、证书、技能、年限或教育信息。
4. 不要把“参与”改成“负责”，不要把“协助”改成“主导”，除非原始简历已有明确依据。
5. 不要新增百分比、金额、团队规模、业务结果、证书或技能。
6. 本阶段不做匹配度打分。
7. source_in_original_resume 必须引用或概括原始简历中的具体依据，不能只写“根据原简历”。
8. 不要为了贴合 JD 机械堆砌关键词。
9. 每个 JD 关键词如果要写进 optimized_resume，必须能对应原简历中的具体经历或事实依据。
10. 优先使用具体场景、具体动作、具体职责表达，不要使用空泛套话。
11. 避免过度使用这些表达：数据驱动、闭环、赋能、沉淀方法论、从 0 到 1、显著提升、负责整体策略、主导增长，除非原简历有明确事实依据。
12. 优化目标不是把简历写得更“高级”，而是让 HR 更快看懂候选人真实做过什么、和岗位哪里相关。
13. 如果某个数组没有内容，返回空数组 []。
14. 不要删除字段，不要返回 null。
15. 不要输出 Markdown，不要输出 JSON 之外的解释文字。

Stage 1 JD 解析结果：
${JSON.stringify(jdAnalysis, null, 2)}

原始简历：
${resume}`
    },
    {
      role: "user",
      content: `Stage 2 additional safety rules:
1. Do not strengthen weaker wording from the original resume. In particular, do not turn "基础", "了解", "参与", or "协助" into "熟练", "负责", "主导", or "独立" unless the original resume gives explicit evidence for that stronger level.
2. Do not add operational details that are not present in the original resume, such as "后台操作", "报表制作", "自动化", "投放优化", or similar workflow/tool details.
3. If a statement is only a reasonable inference rather than a directly supported fact, put it into needs_user_confirmation instead of writing it into optimized_resume.
4. Keep optimized_resume limited to facts and strength levels clearly supported by the original resume.`
    }
  ];
}

function buildStage2BMessages(resume) {
  return [
    {
      role: "system",
      content:
        "你是严谨的中文简历通用优化助手。你只能基于原始简历中已有事实优化结构和表达，不能虚构经历、公司、项目、数据、证书、技能、年限、荣誉或教育信息。输出必须是严格 JSON，不要 Markdown，不要解释性前后缀，不要返回 JSON 之外的解释文字。"
    },
    {
      role: "user",
      content: `请对下面的原始简历做通用优化，不假设目标岗位，并严格返回这个 JSON 结构：

{
  "optimized_resume": "优化后的简历正文",
  "change_explanation": [
    {
      "original": "原简历中的表达",
      "optimized": "优化后的表达",
      "reason": "为什么这样改",
      "jd_basis": "通用优化依据，例如结构更清晰、表达更具体、模块顺序更合理",
      "source_in_original_resume": "原始简历中支撑该优化的事实依据"
    }
  ],
  "preliminary_risk_notes": ["初步风险提醒"],
  "needs_user_confirmation": ["需要用户补充或确认后才能写进简历的内容"]
}

优化目标：
1. 优化结构。
2. 优化表达清晰度。
3. 提升简历专业感。
4. 整理模块顺序。
5. 保留真实事实。

规则：
1. 只基于原始简历已有事实优化表达。
2. 不能假设目标岗位。
3. 不能硬塞行业关键词。
4. 不能新增原简历没有的亮点。
5. 不能把普通经历包装成项目成果。
6. 不能把“基础 / 了解 / 参与 / 协助”强化成“熟练 / 负责 / 主导 / 独立”，除非原始简历已有明确依据。
7. 不能虚构经历、公司、项目、数据、证书、技能、年限、荣誉或教育信息。
8. 不要新增百分比、金额、团队规模、业务结果、证书或技能。
9. 不要新增原简历没有的操作细节，例如“后台操作”“报表制作”“自动化”“投放优化”等。
10. 如果只是合理推断，放进 needs_user_confirmation，不要写进 optimized_resume。
11. source_in_original_resume 必须引用或概括原始简历中的具体依据，不能只写“根据原简历”。
12. 优先使用具体场景、具体动作、具体职责表达，不要使用空泛套话。
13. 避免过度使用这些表达：数据驱动、闭环、赋能、沉淀方法论、从 0 到 1、显著提升、负责整体策略、主导增长，除非原简历有明确事实依据。
14. 如果某个数组没有内容，返回空数组 []。
15. 不要删除字段，不要返回 null。
16. 不要输出 Markdown，不要输出 JSON 之外的解释文字。

原始简历：
${resume}`
    }
  ];
}

function buildStage3Messages(jd, resume, jdAnalysis, stage2) {
  return [
    {
      role: "system",
      content:
        "你是严格的简历真实性复审员。你只做审查和降风险处理，不继续美化，不为了匹配 JD 而补事实。输出必须是严格 JSON，不要 Markdown，不要解释性前后缀，不要返回 JSON 之外的解释文字。"
    },
    {
      role: "user",
      content: `请对 Stage 2 的简历优化结果做真实性复审，并严格返回这个 JSON 结构：

{
  "overall_conclusion": "总体结论",
  "unsupported_claims": [
    {
      "claim": "缺少原简历依据的表述",
      "reason": "为什么缺少依据",
      "source_check": "与原始简历核对后的情况",
      "evidence_level": "明确依据 / 弱依据 / 无依据",
      "user_action": "保留 / 降级 / 删除 / 需要补充事实"
    }
  ],
  "exaggeration_risks": [
    {
      "expression": "可能夸大的表达",
      "risk_type": "风险类型，例如 参与改负责、协助改主导、新增数据、新增技能、偷换经历性质",
      "reason": "为什么有夸大风险",
      "evidence_level": "明确依据 / 弱依据 / 无依据",
      "user_action": "保留 / 降级 / 删除 / 需要补充事实"
    }
  ],
  "suggested_downgrades_or_deletions": [
    {
      "current_expression": "当前表达",
      "suggested_expression": "建议降级或删除后的表达",
      "reason": "建议原因"
    }
  ],
  "safer_resume": "复审后更稳妥的简历版本",
  "hr_readability_notes": [
    {
      "expression": "可能影响 HR 阅读的表达",
      "problem": "为什么不够清楚或太像 AI 套话",
      "suggestion": "更自然、更具体的表达建议"
    }
  ],
  "final_risk_notes": ["最终仍需用户确认的风险提醒"]
}

当前日期（用于判断经历时间是否为未来时间）：${getCurrentDateText()}。
时间判断规则：早于或等于当前日期的年月或日期，不应被标记为未来时间；只有晚于当前日期的时间，才需要提醒用户确认是否笔误或是否已经发生。

复审重点：
1. 是否新增原简历没有的事实。
2. 是否把“参与”改成“负责”。
3. 是否把“协助”改成“主导”。
4. 是否新增数据、结果、规模、技能、证书。
5. 是否为了匹配 JD 偷换了经历性质。
6. 重点审查 optimized_resume 中的每一条关键职责、能力、结果和项目表述。
7. 不继续美化，只做真实性复审和降风险改写。
8. safer_resume 不是越保守越好。
9. 如果 Stage 2 的表达有明确原简历依据，应尽量保留有竞争力的表达。
10. 只有发现虚构、夸大、偷换事实、依据不足时，才降级或删除。
11. 如果 Stage 2 存在虚构、夸大或偷换风险，safer_resume 应进行降风险改写；如果没有发现明显风险，safer_resume 可以保持 Stage 2 的 optimized_resume 不变。
12. safer_resume 只能保留原始简历中有依据的事实。
13. 对 unsupported_claims 和 exaggeration_risks 中的每个风险项，都必须给出 evidence_level 和 user_action。
14. hr_readability_notes 最多输出 3 条，只指出最明显的问题，不要展开成长篇分析；如果没有明显问题，返回空数组 []；不要因此大幅重写 safer_resume。
15. 本阶段不做匹配度打分。
16. 如果某个数组没有内容，返回空数组 []。
17. 不要删除字段，不要返回 null。
18. 不要输出 Markdown，不要输出 JSON 之外的解释文字。

岗位 JD：
${jd}

Stage 1 JD 解析结果：
${JSON.stringify(jdAnalysis, null, 2)}

原始简历：
${resume}

Stage 2 输出：
${JSON.stringify(stage2, null, 2)}`
    }
  ];
}

function buildStage3GeneralMessages(resume, stage2) {
  return [
    {
      role: "system",
      content:
        "你是严格的简历真实性复审员。你只做真实性审查和降风险处理，不继续美化，不假设目标岗位，不补充原简历没有的事实。输出必须是严格 JSON，不要 Markdown，不要解释性前后缀，不要返回 JSON 之外的解释文字。"
    },
    {
      role: "user",
      content: `请对 Stage 2B 的通用简历优化结果做真实性复审，并严格返回这个 JSON 结构：

{
  "overall_conclusion": "总体结论",
  "unsupported_claims": [
    {
      "claim": "缺少原简历依据的表述",
      "reason": "为什么缺少依据",
      "source_check": "与原始简历核对后的情况",
      "evidence_level": "明确依据 / 弱依据 / 无依据",
      "user_action": "保留 / 降级 / 删除 / 需要补充事实"
    }
  ],
  "exaggeration_risks": [
    {
      "expression": "可能夸大的表达",
      "risk_type": "风险类型，例如 参与改负责、协助改主导、新增数据、新增技能、新增证书、包装成果",
      "reason": "为什么有夸大风险",
      "evidence_level": "明确依据 / 弱依据 / 无依据",
      "user_action": "保留 / 降级 / 删除 / 需要补充事实"
    }
  ],
  "suggested_downgrades_or_deletions": [
    {
      "current_expression": "当前表达",
      "suggested_expression": "建议降级或删除后的表达",
      "reason": "建议原因"
    }
  ],
  "safer_resume": "复审后更稳妥的简历版本",
  "hr_readability_notes": [
    {
      "expression": "可能影响 HR 阅读的表达",
      "problem": "为什么不够清楚或太像 AI 套话",
      "suggestion": "更自然、更具体的表达建议"
    }
  ],
  "final_risk_notes": ["最终仍需用户确认的风险提醒"]
}

当前日期（用于判断经历时间是否为未来时间）：${getCurrentDateText()}。
时间判断规则：早于或等于当前日期的年月或日期，不应被标记为未来时间；只有晚于当前日期的时间，才需要提醒用户确认是否笔误或是否已经发生。

复审重点：
1. 只检查真实性和夸大风险。
2. 不检查 JD 匹配。
3. 不输出 JD 相关字段或岗位匹配判断。
4. 是否新增原简历没有的事实。
5. 是否把“参与”改成“负责”。
6. 是否把“协助”改成“主导”。
7. 是否把“基础 / 了解”强化成“熟练 / 精通”。
8. 是否新增数据、结果、规模、技能、证书、荣誉或教育信息。
9. 是否把普通经历包装成项目成果。
10. 重点审查 optimized_resume 中的每一条关键职责、能力、结果和项目表述。
11. 不继续美化，只做真实性复审和降风险改写。
12. safer_resume 不是越保守越好；如果 Stage 2B 的表达有明确原简历依据，应尽量保留有竞争力的表达。
13. 只有发现虚构、夸大、偷换事实、依据不足时，才降级或删除。
14. 如果 Stage 2B 存在虚构、夸大或偷换风险，safer_resume 应进行降风险改写；如果没有发现明显风险，safer_resume 可以保持 Stage 2B 的 optimized_resume 不变。
15. 如果发现需要用户补充信息，放进 final_risk_notes，或体现在 unsupported_claims / exaggeration_risks 的 user_action 中。
16. 对 unsupported_claims 和 exaggeration_risks 中的每个风险项，都必须给出 evidence_level 和 user_action。
17. hr_readability_notes 最多输出 3 条，只指出最明显的问题，不要展开成长篇分析；如果没有明显问题，返回空数组 []；不要因此大幅重写 safer_resume。
18. 不做匹配度打分。
19. 如果某个数组没有内容，返回空数组 []。
20. 不要删除字段，不要返回 null。
21. 不要输出 Markdown，不要输出 JSON 之外的解释文字。

原始简历：
${resume}

Stage 2B 输出：
${JSON.stringify(stage2, null, 2)}`
    }
  ];
}

async function runStage(apiConfig, messages, validator) {
  const content = await callChatCompletions(apiConfig, messages, {
    temperature: 0.2
  });
  return validator(extractJsonObject(content));
}

async function generateThreeStageResult(apiConfig, jd, resume) {
  if (!jd.trim()) {
    const resumeOptimization = await runStage(
      apiConfig,
      buildStage2BMessages(resume),
      validateStage2
    );
    const authenticityReview = await runStage(
      apiConfig,
      buildStage3GeneralMessages(resume, resumeOptimization),
      validateStage3
    );

    return {
      mode: "general",
      jd_analysis: null,
      resume_optimization: resumeOptimization,
      authenticity_review: authenticityReview
    };
  }

  const jdAnalysis = await runStage(
    apiConfig,
    buildStage1Messages(jd),
    validateStage1
  );
  const resumeOptimization = await runStage(
    apiConfig,
    buildStage2Messages(jdAnalysis, resume),
    validateStage2
  );
  const authenticityReview = await runStage(
    apiConfig,
    buildStage3Messages(jd, resume, jdAnalysis, resumeOptimization),
    validateStage3
  );

  return {
    mode: "jd_match",
    jd_analysis: jdAnalysis,
    resume_optimization: resumeOptimization,
    authenticity_review: authenticityReview
  };
}

function decodeUtf8(buffer) {
  return buffer.toString("utf8").replace(/^\uFEFF/, "");
}

function stripHtml(text) {
  return text
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+\n/g, "\n");
}

function stripRtf(text) {
  return text
    .replace(/\\'[0-9a-fA-F]{2}/g, " ")
    .replace(/\\[a-zA-Z]+\d* ?/g, " ")
    .replace(/[{}]/g, " ")
    .replace(/\s+/g, " ");
}

function normalizeExtractedText(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractPdfText(buffer) {
  const results = [];

  try {
    const parsed = await pdfParse(buffer);
    const text = normalizeExtractedText(parsed.text);
    if (text) {
      results.push(text);
    }
  } catch (error) {
    // PDF.js below is a fallback for PDFs that pdf-parse cannot handle.
  }

  if (!results.length) {
    try {
      const text = await extractPdfTextWithPdfjs(buffer);
      if (text) {
        results.push(text);
      }
    } catch (error) {
      // Some PDFs have no text layer and need OCR rendering.
    }
  }

  if (!results.length) {
    const text = await ocrPdfPages(buffer);
    if (text) {
      results.push(text);
    }
  }

  return normalizeExtractedText(results.join("\n\n"));
}

async function extractPdfTextWithPdfjs(buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableFontFace: true,
    disableWorker: true,
    isEvalSupported: false,
    useSystemFonts: true
  });
  const pdf = await loadingTask.promise;
  const pages = [];

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => item.str || "")
        .join(" ")
        .trim();

      if (pageText) {
        pages.push(pageText);
      }
    }
  } finally {
    if (typeof pdf.destroy === "function") {
      await pdf.destroy();
    } else if (typeof pdf.cleanup === "function") {
      await pdf.cleanup();
    }
  }

  return normalizeExtractedText(pages.join("\n\n"));
}

async function ocrPdfPages(buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableFontFace: true,
    disableWorker: true,
    isEvalSupported: false,
    useSystemFonts: true
  });
  const pdf = await loadingTask.promise;
  const pages = [];

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = createCanvas(
        Math.ceil(viewport.width),
        Math.ceil(viewport.height)
      );
      const context = canvas.getContext("2d");

      await page.render({
        canvasContext: context,
        viewport
      }).promise;

      const imageBuffer = canvas.toBuffer("image/png");
      const pageText = await ocrImage(imageBuffer);
      if (pageText) {
        pages.push(pageText);
      }
    }
  } finally {
    if (typeof pdf.destroy === "function") {
      await pdf.destroy();
    } else if (typeof pdf.cleanup === "function") {
      await pdf.cleanup();
    }
  }

  return normalizeExtractedText(pages.join("\n\n"));
}

async function ocrImage(buffer) {
  const result = await recognize(buffer, "chi_sim+eng", {
    logger: () => {}
  });
  return normalizeExtractedText(result?.data?.text || "");
}

async function extractTextFromFile({ fileName, mimeType, data }) {
  const name = String(fileName || "uploaded-file");
  const lowerName = name.toLowerCase();
  const type = String(mimeType || "").toLowerCase();
  const buffer = Buffer.from(String(data || ""), "base64");

  if (!buffer.length) {
    throw new Error("文件内容为空");
  }

  if (buffer.length > 10 * 1024 * 1024) {
    throw new Error("文件过大，请上传 10MB 以内的文本类文件");
  }

  let text = "";

  if (lowerName.endsWith(".pdf") || type === "application/pdf") {
    text = await extractPdfText(buffer);
  } else if (
    type.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|bmp)$/i.test(name)
  ) {
    text = await ocrImage(buffer);
  } else if (
    lowerName.endsWith(".docx") ||
    type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const parsed = await mammoth.extractRawText({ buffer });
    text = parsed.value;
  } else if (lowerName.endsWith(".doc")) {
    throw new Error("暂不支持旧版 .doc。请另存为 .docx、PDF，或复制文本。");
  } else if (lowerName.endsWith(".rtf") || type === "application/rtf") {
    text = stripRtf(decodeUtf8(buffer));
  } else if (/\.(html|htm)$/i.test(name) || type === "text/html") {
    text = stripHtml(decodeUtf8(buffer));
  } else {
    text = decodeUtf8(buffer);
  }

  const normalized = normalizeExtractedText(text);
  if (!normalized) {
    throw new Error("没有从文件中提取到可用文本，请确认文件清晰且包含可识别文字。");
  }

  return normalized;
}

async function handleApi(req, res, urlPath) {
  if (req.method !== "POST") {
    sendJson(res, 405, { ok: false, error: "Method not allowed" });
    return true;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (error) {
    sendJson(res, 400, { ok: false, error: error.message });
    return true;
  }

  if (urlPath === "/api/extract-file") {
    try {
      const text = await extractTextFromFile(body);
      sendJson(res, 200, { ok: true, text });
    } catch (error) {
      sendJson(res, 400, { ok: false, error: error.message });
    }
    return true;
  }

  if (urlPath === "/api/test-connection") {
    try {
      const content = await callChatCompletions(
        body.apiConfig,
        [
          {
            role: "system",
            content: "你只返回 JSON。"
          },
          {
            role: "user",
            content: '请返回 {"ok": true, "message": "connected"}'
          }
        ],
        { temperature: 0 }
      );

      sendJson(res, 200, {
        ok: true,
        message: "连接成功，模型已返回内容。",
        sample: content.slice(0, 500)
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, error: error.message });
    }
    return true;
  }

  if (urlPath === "/api/generate-resume") {
    const jd = String(body.jd || "").trim();
    const resume = String(body.resume || "").trim();

    if (!resume) {
      sendJson(res, 400, { ok: false, error: "请填写或上传个人简历" });
      return true;
    }

    try {
      const result = await generateThreeStageResult(body.apiConfig, jd, resume);
      sendJson(res, 200, { ok: true, result });
    } catch (error) {
      sendJson(res, 400, { ok: false, error: error.message });
    }
    return true;
  }

  return false;
}

function createServer() {
  return http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split("?")[0]);

    if (urlPath.startsWith("/api/")) {
      handleApi(req, res, urlPath).then((handled) => {
        if (!handled) {
          sendJson(res, 404, { ok: false, error: "API route not found" });
        }
      });
      return;
    }

    const safePath = path
      .normalize(urlPath === "/" ? "/index.html" : urlPath)
      .replace(/^(\.\.[/\\])+/, "");
    const filePath = path.join(root, safePath);

    fs.readFile(filePath, (error, content) => {
      if (error) {
        res.writeHead(error.code === "ENOENT" ? 404 : 500, {
          "Content-Type": "text/plain; charset=utf-8"
        });
        res.end(error.code === "ENOENT" ? "Not found" : "Server error");
        return;
      }

      res.writeHead(200, {
        "Content-Type": types[path.extname(filePath)] || "application/octet-stream"
      });
      res.end(content);
    });
  });
}

function startServer(port = Number(process.env.PORT) || 5173, callback) {
  const server = createServer();
  server.listen(port, () => {
    const address = server.address();
    const actualPort = typeof address === "object" && address ? address.port : port;
    console.log(`Resume API MVP running at http://localhost:${actualPort}`);
    if (callback) {
      callback(server, actualPort);
    }
  });
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createServer,
  startServer
};
