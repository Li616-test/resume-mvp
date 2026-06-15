const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const { startServer } = require("../server");

const root = path.join(__dirname, "..");
const supportedCount = Number(process.argv[4] || 10);

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function normalizeText(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function readLocalApiConfig() {
  const configPath = path.join(root, "api-config.local.json");
  let localConfig = {};

  if (fs.existsSync(configPath)) {
    localConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  }

  const apiConfig = {
    baseUrl: process.env.DEEPSEEK_BASE_URL || localConfig.baseUrl,
    apiKey: process.env.DEEPSEEK_API_KEY || localConfig.apiKey,
    model: process.env.DEEPSEEK_MODEL || localConfig.model
  };

  if (!apiConfig.baseUrl || !apiConfig.apiKey || !apiConfig.model) {
    throw new Error(
      "Missing API config. Set env vars or create api-config.local.json from api-config.local.example.json."
    );
  }

  if (/your-api-key|xxxxxxxx/i.test(apiConfig.apiKey)) {
    throw new Error("The local API key still looks like a placeholder.");
  }

  return apiConfig;
}

async function postJson(port, urlPath, body) {
  const response = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) {
    throw new Error(data.error || `Request failed: ${response.status}`);
  }
  return data;
}

async function extractFileText(port, filePath) {
  const buffer = await fsp.readFile(filePath);
  const data = await postJson(port, "/api/extract-file", {
    fileName: path.basename(filePath),
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    data: buffer.toString("base64")
  });

  return normalizeText(data.text);
}

function splitJobDescriptions(text) {
  const normalized = normalizeText(text);
  const lines = normalized.split("\n");
  const starts = [];

  lines.forEach((line, index) => {
    if (!line.includes("岗位名称：")) {
      return;
    }

    const previous = lines[index - 1] || "";
    if (/^\s*\d+[.．]/.test(previous)) {
      starts.push(index - 1);
      return;
    }

    starts.push(index);
  });

  return starts.map((start, index) => {
    const end = starts[index + 1] ?? lines.length;
    return normalizeText(lines.slice(start, end).join("\n"));
  });
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getResumeStartPattern() {
  const delimiter = escapeRegExp("｜");
  return new RegExp(
    `[^\\n]+?${delimiter}[^\\n]+?\\n+138-0000-\\d{4}[^\\n]*`,
    "g"
  );
}

function splitResumes(text) {
  const normalized = normalizeText(text);
  const parts = [];
  const pattern = getResumeStartPattern();
  const starts = [];
  let match;

  while ((match = pattern.exec(normalized))) {
    starts.push(match.index);
  }

  starts.forEach((start, index) => {
    const end = starts[index + 1] ?? normalized.length;
    const cleaned = normalizeText(
      normalized
        .slice(start, end)
        .replace(/\n?测试标签（非简历正文）：[^\n]*/g, "")
    );
    parts.push(cleaned);
  });

  return parts;
}

function labelFromText(text, fallback) {
  const firstLine = normalizeText(text).split("\n")[0] || fallback;
  return firstLine.slice(0, 60);
}

function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function run() {
  const jdDocPath = process.argv[2];
  const resumeDocPath = process.argv[3];

  if (!jdDocPath || !resumeDocPath) {
    throw new Error(
      "Usage: node scripts/run-deepseek-batch-test.js <jd-docx> <resume-docx> [count]"
    );
  }

  const apiConfig = readLocalApiConfig();
  const runDir = path.join(root, "test-runs", `deepseek-${timestamp()}`);
  await fsp.mkdir(runDir, { recursive: true });

  const serverInfo = await new Promise((resolve) => {
    const server = startServer(0, (instance, port) => {
      resolve({ server, port });
    });
  });

  const summary = {
    started_at: new Date().toISOString(),
    base_url: apiConfig.baseUrl,
    model: apiConfig.model,
    jd_doc: jdDocPath,
    resume_doc: resumeDocPath,
    requested_runs: supportedCount,
    run_dir: runDir,
    runs: []
  };

  try {
    const jdText = await extractFileText(serverInfo.port, jdDocPath);
    const resumeText = await extractFileText(serverInfo.port, resumeDocPath);
    const jds = splitJobDescriptions(jdText);
    const resumes = splitResumes(resumeText);

    if (jds.length < 1 || resumes.length < 1) {
      throw new Error(`Could not split inputs. Found ${jds.length} JDs and ${resumes.length} resumes.`);
    }

    const pairs = [];
    jds.forEach((jd, jdIndex) => {
      resumes.forEach((resume, resumeIndex) => {
        pairs.push({ jd, jdIndex, resume, resumeIndex });
      });
    });

    const selected = shuffled(pairs).slice(0, Math.min(supportedCount, pairs.length));
    summary.detected_jd_count = jds.length;
    summary.detected_resume_count = resumes.length;
    summary.selected_run_count = selected.length;

    for (let index = 0; index < selected.length; index += 1) {
      const pair = selected[index];
      const runId = `run-${String(index + 1).padStart(2, "0")}`;
      const runStarted = Date.now();
      const runRecord = {
        run_id: runId,
        jd_index: pair.jdIndex + 1,
        jd_label: labelFromText(pair.jd, `JD ${pair.jdIndex + 1}`),
        resume_index: pair.resumeIndex + 1,
        resume_label: labelFromText(pair.resume, `Resume ${pair.resumeIndex + 1}`),
        started_at: new Date().toISOString()
      };

      console.log(
        `[${index + 1}/${selected.length}] ${runRecord.jd_label} -> ${runRecord.resume_label}`
      );

      try {
        const response = await postJson(serverInfo.port, "/api/generate-resume", {
          apiConfig,
          jd: pair.jd,
          resume: pair.resume
        });

        runRecord.ok = true;
        runRecord.duration_ms = Date.now() - runStarted;
        runRecord.output_file = `${runId}.json`;

        await fsp.writeFile(
          path.join(runDir, runRecord.output_file),
          JSON.stringify(
            {
              ...runRecord,
              jd: pair.jd,
              resume: pair.resume,
              result: response.result
            },
            null,
            2
          ),
          "utf8"
        );
      } catch (error) {
        runRecord.ok = false;
        runRecord.duration_ms = Date.now() - runStarted;
        runRecord.error = error.message;
        runRecord.output_file = `${runId}.error.json`;

        await fsp.writeFile(
          path.join(runDir, runRecord.output_file),
          JSON.stringify(
            {
              ...runRecord,
              jd: pair.jd,
              resume: pair.resume
            },
            null,
            2
          ),
          "utf8"
        );
      }

      summary.runs.push(runRecord);
      await fsp.writeFile(
        path.join(runDir, "summary.json"),
        JSON.stringify(summary, null, 2),
        "utf8"
      );
    }
  } finally {
    summary.finished_at = new Date().toISOString();
    await fsp.writeFile(
      path.join(runDir, "summary.json"),
      JSON.stringify(summary, null, 2),
      "utf8"
    );
    await new Promise((resolve) => serverInfo.server.close(resolve));
  }

  console.log(`Done. Results: ${runDir}`);
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
