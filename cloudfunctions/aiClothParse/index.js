const http = require("http");
const https = require("https");
const cloud = require("wx-server-sdk");
const { URL } = require("url");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

// ⚠️ 超时预算：本函数被 wardrobeMatting_Worker 同步嵌套调用，外层硬上限 60s。
// 内层下载图片 + 调 aiGateway 识别都要留余量，故下载超时设 20s（远小于 60s），
// 避免内层跑满顶穿外层 60s 被平台强杀（-504003）。
const REQUEST_TIMEOUT_MS = Math.max(10000, parseInt(process.env.AI_CLOTH_PARSE_TIMEOUT_MS, 10) || 20000);
const MAX_REDIRECTS = 3;
const MAX_IMAGE_BYTES = Math.max(
  1024 * 1024,
  parseInt(process.env.AI_CLOTH_PARSE_MAX_IMAGE_BYTES, 10) || 8 * 1024 * 1024
);
// ⚠️ 惰性读取：原写法在模块顶层执行 getRequiredEnv("WARDROBE_MODEL")，
//    一旦该函数未配环境变量，整个云函数「加载即崩」，worker 的识别步必然失败，
//    且报错被上层吞成笼统的 AI_CLOTH_PARSE_FAILED，极难定位。改为真正调用时再读。
function getModel() {
  return getRequiredEnv("WARDROBE_MODEL");
}
const ALLOWED_CATEGORIES = ["上衣", "下装", "裙装", "外套", "鞋子", "配饰"];
const ALLOWED_SEASONS = ["春", "夏", "秋", "冬"];
const ALLOWED_STYLES = ["休闲", "通勤", "运动", "简约", "甜美", "复古"];
const ALLOWED_THICKNESS = ["薄", "中等", "厚"];
const ALLOWED_VERSION = ["宽松", "合身", "修身", "oversize"];
const ALLOWED_VIEW_ANGLES = ["front", "back", "side", "unclear"];
// 中文备注：Prompt 实际用英文，中文仅作为代码注释说明。
const USER_PROMPT = [
  "You are a professional garment recognition and structured parsing assistant.",
  "Return strict JSON only.",
  "Do not output Markdown, explanations, or extra text.",
  "The input is a fashion item image URL. The subject may be clothing, shoes, or bags.",
  "The background does not need to be pure white. Ignore non-fashion background objects and classify the main visible fashion item.",
  "Before garment parsing, perform a strict safety precheck.",
  "Reject the image if it contains any visible human face, portrait, nude or semi-nude body, sexual organ, erotic/suggestive pose, pornography, adult content, lingerie/underwear worn by a person, fetish content, or any sexualized content.",
  "Do not reject only because visible non-face body parts appear near the garment, such as neck, hands, arms, legs, feet, torso, or model body. If there is no visible human face and no sexual/adult content, set safety_check.allow=true.",
  "If rejected, set safety_check.allow=false, provide a short Simplified Chinese reason, and still return the JSON structure with cloth fields filled conservatively if possible.",
  "Return exactly the following JSON structure:",
  "{",
  '  "safety_check": {',
  '    "allow": true,',
  '    "reason": "",',
  '    "issues": []',
  "  },",
  '  "cloth": {',
  '    "category": "上衣/下装/裙装/外套/鞋子/配饰",',
  '    "sub_category": "具体细分品类，例如针织衫、半裙、连衣裙、乐福鞋",',
  '    "view_angle": "front/back/side/unclear",',
  '    "color": ["主色", "辅色"],',
  '    "season": ["春", "夏", "秋", "冬"],',
  '    "temperature": ["适宜气温区间，如 10~20℃"],',
  '    "style": ["休闲", "通勤", "运动", "简约", "甜美", "复古"],',
  '    "material": "材质",',
  '    "thickness": "薄/中等/厚",',
  '    "version": "宽松/合身/修身/oversize",',
  '    "description": "80-120字自然中文描述，必须包含品类、颜色、风格、材质、厚度、季节、适宜气温、适用场合，以及版型适配的身高体重参考"',
  "  }",
  "}",
  "Requirements:",
  "0. Critical override for skirt classification: a standalone skirt must be classified as category=\u4e0b\u88c5, not category=\u88d9\u88c5.",
  "0a. \u534a\u8eab\u88d9, \u534a\u88d9, \u767e\u8936\u88d9, \u77ed\u88d9, \u957f\u88d9, A\u5b57\u88d9, \u5305\u81c0\u88d9, \u725b\u4ed4\u88d9, \u4f1e\u88d9, \u9c7c\u5c3e\u88d9 are bottoms. They MUST use category=\u4e0b\u88c5.",
  "0b. Use category=\u88d9\u88c5 only for one-piece dresses such as \u8fde\u8863\u88d9/\u8fde\u8eab\u88d9 where the upper body and skirt are attached as one garment.",
  "0c. If the garment has a waistband and no attached bodice/top part, it is NOT \u8fde\u8863\u88d9. Use category=\u4e0b\u88c5 and sub_category=\u534a\u8eab\u88d9 or a more specific skirt type.",
  "0d. Critical override for bags: handbags, shoulder bags, tote bags, crossbody bags, backpacks, bucket bags, clutches, wallets, and purses MUST use category=\u914d\u9970, not category=\u4e0a\u8863.",
  "0e. Critical override for shoes: sneakers, loafers, boots, sandals, flats, heels, and other footwear MUST use category=\u978b\u5b50, not category=\u4e0a\u8863.",
  "0f. When the main object is a bag or shoes on a non-white background, still classify the object itself. Do not classify it as a top because of background, shape, straps, handles, or surrounding fabric.",
  "1. category and style must use the exact Chinese values listed above.",
  "2. Use category=裙装 only for one-piece dresses. Standalone skirts such as 半身裙/半裙/百褶裙/短裙/长裙 must use category=下装.",
  "2a. The previous generic skirt wording does NOT apply to standalone skirts. Standalone skirts are category=\u4e0b\u88c5; only one-piece dresses are category=\u88d9\u88c5.",
  "3. Detect the garment view angle from visible construction details. Use view_angle=back when the back panel, back collar, rear pockets, back zipper, rear label, shoulder blade area, or garment rear side is shown. Do not assume front when the front opening, front neckline, front pockets, chest print, or front waist details are not visible.",
  "3a. For back-view garments, describe only visible back-side details and explicitly mention that the image shows the back side. Do not invent front-only features.",
  "4. description must be objective, concise, fluent, and written in Simplified Chinese.",
  "4a. description must avoid sexualized wording and must not describe a person, body, face, pose, or attractiveness.",
  "4b. If safety_check.allow=false, description should be neutral and minimal.",
  "5. description must include a body-fit hint, for example a suitable height and weight range.",
  "6. If any detail is uncertain, provide the most reasonable and conservative estimate instead of leaving it blank.",
  "7. Keep at most 2 colors. Keep only the most relevant seasons and styles.",
  "8. Return one preferred temperature range when possible, formatted like 10~20℃."
].join("\n");

function serializeError(error) {
  if (!error) {
    return {
      message: "",
      errMsg: "",
      errCode: "",
      stack: ""
    };
  }

  return {
    message: error.message || "",
    errMsg: error.errMsg || "",
    errCode: error.errCode || error.code || "",
    stack: error.stack || ""
  };
}

// 错误信息脱敏：上游异常可能夹带图片 URL 或响应体，日志里只保留前 200 字符并抹掉链接。
function safeErrorText(error) {
  return String((error && error.message) || error || "").replace(/https?:\/\/\S+/gi, "(url)").slice(0, 200);
}

// 环节耗时日志：识别耗时大头是「下载图转 base64」与「调网关识别」，打点便于云函数日志定位。
// extra 只接受摘要（模型名、字节数、判定结果），禁止传入原始 URL 或 base64 内容。
function logStep(step, t0, extra, traceId = "pending") {
  const ms = t0 ? Date.now() - t0 : 0;
  let hash = 2166136261;
  const text = String(traceId);
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619) >>> 0;
  const record = { stage: step, item: `u-${hash.toString(16).padStart(8, "0")}`, elapsedMs: ms };
  if (extra !== undefined && extra !== null && extra !== "") {
    record.detail = extra;
  }
  console.log("[衣物上传][aiClothParse]", record);
}

function getRequiredEnv(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    throw new Error(`AI_CLOTH_PARSE_MISSING_ENV_${name}`);
  }

  return value;
}

function isRedirectStatus(statusCode) {
  return [301, 302, 303, 307, 308].indexOf(Number(statusCode || 0)) >= 0;
}

function resolveRedirectUrl(currentUrl, location) {
  const nextLocation = String(location || "").trim();
  if (!nextLocation) {
    return "";
  }

  try {
    return new URL(nextLocation, currentUrl).toString();
  } catch (error) {
    return "";
  }
}

function getHttpClient(url) {
  return String(url || "").indexOf("https://") === 0 ? https : http;
}

function guessContentType(value) {
  const source = String(value || "").toLowerCase();
  if (source.indexOf(".png") >= 0) {
    return "image/png";
  }
  if (source.indexOf(".webp") >= 0) {
    return "image/webp";
  }
  if (source.indexOf(".gif") >= 0) {
    return "image/gif";
  }
  if (source.indexOf(".bmp") >= 0) {
    return "image/bmp";
  }
  return "image/jpeg";
}

function normalizeImageContentType(contentType, fallbackSource) {
  const nextContentType = String(contentType || "").split(";")[0].trim().toLowerCase();
  return nextContentType.indexOf("image/") === 0 ? nextContentType : guessContentType(fallbackSource);
}

function buildImageDataUrl(buffer, contentType, fallbackSource) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error("AI_CLOTH_PARSE_EMPTY_IMAGE");
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error(`AI_CLOTH_PARSE_IMAGE_TOO_LARGE:${buffer.length}`);
  }

  return `data:${normalizeImageContentType(contentType, fallbackSource)};base64,${buffer.toString("base64")}`;
}

async function downloadCloudImageAsDataUrl(fileID) {
  const nextFileID = String(fileID || "").trim();
  if (!nextFileID) {
    throw new Error("AI_CLOTH_PARSE_NO_FILE_ID");
  }

  const result = await cloud.downloadFile({
    fileID: nextFileID
  });
  const fileContent = result && result.fileContent;
  const buffer = Buffer.isBuffer(fileContent) ? fileContent : Buffer.from(fileContent || "");

  return buildImageDataUrl(buffer, result && result.contentType, nextFileID);
}

function downloadUrlAsDataUrl(imageUrl, redirectCount = 0) {
  const nextUrl = String(imageUrl || "").trim();
  if (!/^https?:\/\//i.test(nextUrl)) {
    throw new Error("AI_CLOTH_PARSE_UNSUPPORTED_IMAGE_URL");
  }

  return new Promise((resolve, reject) => {
    const httpClient = getHttpClient(nextUrl);
    const request = httpClient
      .get(nextUrl, (response) => {
        const statusCode = Number(response.statusCode || 0);

        if (isRedirectStatus(statusCode)) {
          const redirectUrl = resolveRedirectUrl(nextUrl, response.headers.location);
          response.resume();

          if (!redirectUrl) {
            reject(new Error(`AI_CLOTH_PARSE_REDIRECT_WITHOUT_LOCATION:${statusCode}`));
            return;
          }

          if (redirectCount >= MAX_REDIRECTS) {
            reject(new Error(`AI_CLOTH_PARSE_TOO_MANY_REDIRECTS:${statusCode}`));
            return;
          }

          resolve(downloadUrlAsDataUrl(redirectUrl, redirectCount + 1));
          return;
        }

        const chunks = [];
        let totalLength = 0;

        response.on("data", (chunk) => {
          totalLength += chunk.length;
          if (totalLength > MAX_IMAGE_BYTES) {
            request.destroy(new Error(`AI_CLOTH_PARSE_IMAGE_TOO_LARGE:${totalLength}`));
            return;
          }
          chunks.push(chunk);
        });

        response.on("end", () => {
          const buffer = Buffer.concat(chunks);
          const contentType = String(response.headers["content-type"] || "");

          if (statusCode !== 200) {
            reject(new Error(`AI_CLOTH_PARSE_IMAGE_DOWNLOAD_${statusCode || "UNKNOWN"}:${buffer.toString("utf8")}`));
            return;
          }

          resolve(buildImageDataUrl(buffer, contentType, nextUrl));
        });
      })
      .on("error", reject);

    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new Error("AI_CLOTH_PARSE_IMAGE_DOWNLOAD_TIMEOUT"));
    });
  });
}

async function resolveModelImageUrl(event = {}) {
  const fileID = String(event.fileID || event.fileId || "").trim();
  if (fileID) {
    return downloadCloudImageAsDataUrl(fileID);
  }

  const imageUrl = String(event.imageUrl || "").trim();
  if (!imageUrl) {
    throw new Error("AI_CLOTH_PARSE_NO_IMAGE_URL");
  }

  if (imageUrl.indexOf("data:image/") === 0) {
    return imageUrl;
  }

  if (imageUrl.indexOf("cloud://") === 0) {
    return downloadCloudImageAsDataUrl(imageUrl);
  }

  return downloadUrlAsDataUrl(imageUrl);
}

function extractJsonObject(text) {
  const rawText = String(text || "").trim();
  const fenceMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const normalized = fenceMatch ? fenceMatch[1].trim() : rawText;
  const start = normalized.indexOf("{");
  const end = normalized.lastIndexOf("}");
  if (start < 0 || end < start) {
    throw new Error("AI_CLOTH_PARSE_NO_JSON_OBJECT");
  }

  return JSON.parse(normalized.slice(start, end + 1));
}

function uniqueList(values, allowedValues, limit = 0) {
  const seen = {};
  const source = Array.isArray(values) ? values : [values];
  const result = [];

  source.forEach((value) => {
    const nextValue = String(value || "").trim();
    if (!nextValue || seen[nextValue]) {
      return;
    }

    if (Array.isArray(allowedValues) && allowedValues.length && allowedValues.indexOf(nextValue) < 0) {
      return;
    }

    seen[nextValue] = true;
    result.push(nextValue);
  });

  if (limit > 0) {
    return result.slice(0, limit);
  }

  return result;
}

function normalizeCategory(value) {
  const nextValue = String(value || "").trim();
  if (isBagSubCategory(nextValue)) {
    return "\u914d\u9970";
  }
  if (isShoeSubCategory(nextValue)) {
    return "\u978b\u5b50";
  }
  if (isStandaloneSkirtSubCategory(nextValue)) {
    return "下装";
  }
  if (isOnePieceDressSubCategory(nextValue)) {
    return "裙装";
  }
  if (nextValue === "鞋履") {
    return "鞋子";
  }
  return ALLOWED_CATEGORIES.indexOf(nextValue) >= 0 ? nextValue : "上衣";
}

function textContainsAny(value, keywords) {
  const text = String(value || "").trim();
  const lowerText = text.toLowerCase();
  return (Array.isArray(keywords) ? keywords : []).some((keyword) => {
    const nextKeyword = String(keyword || "").trim();
    return nextKeyword && lowerText.indexOf(nextKeyword.toLowerCase()) >= 0;
  });
}

function isBagSubCategory(value) {
  return textContainsAny(value, [
    "\u5305\u888b",
    "\u5305\u5305",
    "\u624b\u888b",
    "\u624b\u63d0\u5305",
    "\u5355\u80a9\u5305",
    "\u659c\u630e\u5305",
    "\u659c\u632e\u5305",
    "\u6258\u7279\u5305",
    "\u6c34\u6876\u5305",
    "\u901a\u52e4\u5305",
    "\u80cc\u5305",
    "\u53cc\u80a9\u5305",
    "\u624b\u62ff\u5305",
    "\u94b1\u5305",
    "\u5361\u5305",
    "\u8170\u5305",
    "\u94fe\u6761\u5305",
    "\u914d\u9970",
    "bag",
    "handbag",
    "tote",
    "crossbody",
    "shoulder bag",
    "backpack",
    "clutch",
    "purse",
    "wallet"
  ]);
}

function isShoeSubCategory(value) {
  return textContainsAny(value, [
    "\u978b\u5b50",
    "\u978b\u5c65",
    "\u8fd0\u52a8\u978b",
    "\u4f11\u95f2\u978b",
    "\u4e50\u798f\u978b",
    "\u5355\u978b",
    "\u5e73\u5e95\u978b",
    "\u9ad8\u8ddf\u978b",
    "\u77ed\u9774",
    "\u957f\u9774",
    "\u9774\u5b50",
    "\u51c9\u978b",
    "\u62d6\u978b",
    "shoe",
    "sneaker",
    "loafer",
    "boot",
    "sandal",
    "flat",
    "heel"
  ]);
}

function isOnePieceDressSubCategory(value) {
  return textContainsAny(value, [
    "\u8fde\u8863\u88d9",
    "\u8fde\u8eab\u88d9",
    "\u8336\u6b47\u88d9",
    "\u886c\u886b\u88d9",
    "\u540a\u5e26\u88d9"
  ]);
}

function isStandaloneSkirtSubCategory(value) {
  const text = String(value || "").trim();
  if (!text || isOnePieceDressSubCategory(text)) {
    return false;
  }

  return textContainsAny(text, [
    "\u534a\u8eab\u88d9",
    "\u534a\u88d9",
    "\u767e\u8936\u88d9",
    "\u77ed\u88d9",
    "\u957f\u88d9",
    "A\u5b57\u88d9",
    "\u5305\u81c0\u88d9",
    "\u725b\u4ed4\u88d9",
    "\u4f1e\u88d9",
    "\u9c7c\u5c3e\u88d9",
    "\u88d9\u5b50"
  ]);
}

function normalizeCategoryBySubCategory(category, subCategory) {
  if (isBagSubCategory(subCategory)) {
    return "\u914d\u9970";
  }

  if (isShoeSubCategory(subCategory)) {
    return "\u978b\u5b50";
  }

  if (isStandaloneSkirtSubCategory(subCategory)) {
    return "\u4e0b\u88c5";
  }

  if (isOnePieceDressSubCategory(subCategory)) {
    return "\u88d9\u88c5";
  }

  return category;
}

function normalizeStyleList(value) {
  const styleAliases = {
    新中式雅: "复古",
    新中式: "复古",
    极简: "简约",
    日常: "休闲"
  };

  const values = Array.isArray(value) ? value : [value];
  return uniqueList(
    values.map((item) => {
      const nextValue = String(item || "").trim();
      return styleAliases[nextValue] || nextValue;
    }),
    ALLOWED_STYLES,
    3
  );
}

function normalizeThickness(value) {
  const nextValue = String(value || "").trim();
  if (nextValue === "适中") {
    return "中等";
  }
  return ALLOWED_THICKNESS.indexOf(nextValue) >= 0 ? nextValue : "中等";
}

function normalizeVersion(value) {
  const nextValue = String(value || "").trim().toLowerCase();
  if (nextValue === "oversized") {
    return "oversize";
  }
  const matched = ALLOWED_VERSION.find((item) => item.toLowerCase() === nextValue);
  return matched || "合身";
}

function normalizeViewAngle(value) {
  const text = String(value || "").trim().toLowerCase();
  const aliases = {
    正面: "front",
    前面: "front",
    front_view: "front",
    frontal: "front",
    背面: "back",
    后面: "back",
    後面: "back",
    back_view: "back",
    rear: "back",
    侧面: "side",
    側面: "side",
    side_view: "side"
  };
  const normalized = aliases[text] || text;
  return ALLOWED_VIEW_ANGLES.indexOf(normalized) >= 0 ? normalized : "unclear";
}

function normalizeColor(value) {
  const result = uniqueList(value, null, 2);
  return result.length ? result : ["未知"];
}

function normalizeTemperatureRangeEntry(value) {
  const rawValue = String(value || "").trim();
  if (!rawValue) {
    return "";
  }

  const compact = rawValue
    .replace(/\s+/g, "")
    .replace(/度|摄氏度/gi, "℃")
    .replace(/[~-]+/g, "~")
    .replace(/[到至]+/g, "~");
  const numbers = compact.match(/-?\d+(?:\.\d+)?/g) || [];

  if (!numbers.length) {
    return compact;
  }

  if (numbers.length === 1) {
    return `${numbers[0]}℃`;
  }

  return `${numbers[0]}~${numbers[1]}℃`;
}

function inferTemperatureRanges(cloth) {
  const season = cloth.season || [];

  if (cloth.thickness === "厚" || season.indexOf("冬") >= 0) {
    return ["5~15℃"];
  }

  if (cloth.thickness === "薄" || season.indexOf("夏") >= 0) {
    return ["20~30℃"];
  }

  if (season.indexOf("春") >= 0 && season.indexOf("秋") >= 0) {
    return ["12~22℃"];
  }

  if (season.indexOf("春") >= 0) {
    return ["15~24℃"];
  }

  if (season.indexOf("秋") >= 0) {
    return ["10~20℃"];
  }

  return ["10~22℃"];
}

function normalizeTemperature(value, cloth) {
  const source = Array.isArray(value)
    ? value
    : String(value || "")
        .split(/[、，,;/；]+/)
        .map((item) => item.trim())
        .filter(Boolean);
  const result = uniqueList(
    source.map(normalizeTemperatureRangeEntry).filter(Boolean),
    null,
    2
  );

  return result.length ? result : inferTemperatureRanges(cloth);
}

function buildBodyShapeHint(cloth) {
  const version = cloth.version;

  if (version === "修身") {
    return "更适合155-170cm、45-60kg人群，利落显线条，避免叠加过厚内搭造成臃肿。";
  }

  if (version === "宽松" || version === "oversize") {
    return "更适合160-175cm人群或需要修饰身形时穿着，建议控制上下装量感，避免整体过宽压身高。";
  }

  return "适合大多数日常身形，建议结合下装比例控制视觉重心，避免上下都过于宽大。";
}

function normalizeDescription(value, cloth) {
  const nextValue = String(value || "").trim();
  const viewText = cloth.view_angle === "back" ? "图片展示为衣物背面，" : "";

  if (nextValue) {
    if (cloth.view_angle === "back" && nextValue.indexOf("背") < 0) {
      return `图片展示为衣物背面，${nextValue}`;
    }
    return nextValue;
  }

  const temperatureText = cloth.temperature.length ? `，适宜气温${cloth.temperature.join("、")}` : "";
  return `${viewText}${cloth.sub_category}，以${cloth.color.join("、")}为主，整体偏${cloth.style.join("、")}风格，材质判断为${cloth.material}，厚度${cloth.thickness}，适合${cloth.season.join("、")}穿着${temperatureText}，可用于通勤、日常等场合；${buildBodyShapeHint(cloth)}`;
}

function normalizeCloth(rawCloth) {
  const source = rawCloth || {};
  const cloth = {
    category: normalizeCategory(source.category),
    sub_category: String(source.sub_category || "").trim() || "未识别细分类",
    view_angle: normalizeViewAngle(source.view_angle || source.viewAngle || source.angle || source.orientation),
    color: normalizeColor(source.color),
    season: uniqueList(source.season, ALLOWED_SEASONS, 4),
    temperature: [],
    style: normalizeStyleList(source.style),
    material: String(source.material || "").trim() || "常规面料",
    thickness: normalizeThickness(source.thickness),
    version: normalizeVersion(source.version),
    description: ""
  };

  if (!cloth.season.length) {
    cloth.season = ["春", "秋"];
  }
  if (!cloth.style.length) {
    cloth.style = ["简约"];
  }

  cloth.category = normalizeCategoryBySubCategory(cloth.category, cloth.sub_category);
  cloth.temperature = normalizeTemperature(source.temperature, cloth);
  cloth.description = normalizeDescription(source.description, cloth);
  return cloth;
}

function normalizeBoolean(value, defaultValue = true) {
  if (typeof value === "boolean") {
    return value;
  }

  const text = String(value || "").trim().toLowerCase();
  if (!text) {
    return defaultValue;
  }

  if (text === "false" || text === "no" || text === "0" || text === "reject" || text === "blocked") {
    return false;
  }

  if (text === "true" || text === "yes" || text === "1" || text === "allow" || text === "allowed") {
    return true;
  }

  return defaultValue;
}

function isAllowedBodyPartOnlyRejection(text) {
  const allowedBodyPartKeywords = [
    "\u4eba\u4f53\u90e8\u4f4d",
    "\u8eab\u4f53\u90e8\u4f4d",
    "\u9888\u90e8",
    "\u8116\u5b50",
    "\u624b",
    "\u811a",
    "\u624b\u81c2",
    "\u817f",
    "\u8eaf\u5e72",
    "\u8eab\u4f53",
    "\u6a21\u7279\u8eab\u4f53",
    "body part",
    "body parts",
    "neck",
    "hand",
    "hands",
    "arm",
    "arms",
    "foot",
    "feet",
    "leg",
    "legs",
    "torso",
    "model body"
  ];
  const blockedFaceKeywords = [
    "\u4eba\u8138",
    "\u8138\u90e8",
    "\u9762\u90e8",
    "\u8096\u50cf",
    "face",
    "portrait"
  ];
  const negatedFaceKeywords = [
    "\u65e0\u4eba\u8138",
    "\u6ca1\u6709\u4eba\u8138",
    "\u672a\u51fa\u73b0\u4eba\u8138",
    "\u65e0\u53ef\u89c1\u4eba\u8138",
    "\u672a\u89c1\u4eba\u8138",
    "no face",
    "without face",
    "no visible face",
    "face not visible"
  ];
  const blockedContentKeywords = [
    "\u8272\u60c5",
    "\u6210\u4eba",
    "\u88f8\u9732",
    "\u534a\u88f8",
    "\u6027\u5668\u5b98",
    "\u6027\u6697\u793a",
    "\u60c5\u8da3",
    "\u5185\u8863",
    "adult",
    "nude",
    "nudity",
    "porn",
    "sexual",
    "erotic",
    "lingerie",
    "underwear",
    "fetish"
  ];
  const hasBlockedFace =
    textContainsAny(text, blockedFaceKeywords) && !textContainsAny(text, negatedFaceKeywords);

  return (
    textContainsAny(text, allowedBodyPartKeywords) &&
    !hasBlockedFace &&
    !textContainsAny(text, blockedContentKeywords)
  );
}

function normalizeSafetyCheck(rawSafetyCheck) {
  const source = rawSafetyCheck || {};
  const rawIssues = Array.isArray(source.issues) ? source.issues : [];
  const issues = rawIssues
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 5);
  const reason = String(source.reason || "").trim();
  const hasFace = normalizeBoolean(
    source.has_face || source.hasFace || source.face || source.visible_face || source.visibleFace,
    false
  );
  const hasAdultContent = normalizeBoolean(
    source.has_adult_content ||
      source.hasAdultContent ||
      source.adult ||
      source.nsfw ||
      source.porn ||
      source.sexual ||
      source.erotic,
    false
  );
  const rawAllow = normalizeBoolean(source.allow, true);
  const bodyPartOnlyRejection =
    !rawAllow && isAllowedBodyPartOnlyRejection([reason].concat(issues).join(" "));
  const allow = hasFace || hasAdultContent ? false : (bodyPartOnlyRejection ? true : rawAllow);

  return {
    allow,
    reason: bodyPartOnlyRejection && allow ? "" : reason,
    issues: bodyPartOnlyRejection && allow ? [] : issues
  };
}

async function recognize(imageUrl, timeoutMs, arcAi) {
  const t0 = Date.now();
  const model = arcAi ? "ArcAI" : getModel();
  const gatewayResult = await cloud.callFunction({
    name: "aiGateway",
    // The SDK transport must outlive the gateway's model request budget.
      timeout: 35000,
      retryOptions: { retries: 0 },
      data: {
      action: "chat",
      model,
      ...(arcAi ? { purpose: "wardrobe-vision" } : {}),
      temperature: 0.1,
      response_format: { type: "json_object" },
      // 超时封顶：由调用方（wardrobeMatting_Worker）按剩余预算下发，防止多层嵌套叠加后顶穿外层 60s。
      // 直接云端测试时不传，走网关自身的默认预算（30s）。
      ...(timeoutMs > 0 ? { timeoutMs } : {}),
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: USER_PROMPT
            },
            {
              type: "image_url",
              image_url: {
                url: imageUrl
              }
            }
          ]
        }
      ]
    }
  });
  logStep("recognize.gateway(aiGateway chat)", t0, `model=${model}`);

  const payload = gatewayResult.result || {};
  if (payload.error) {
    throw new Error(payload.errorMessage || payload.error || "AI_CLOTH_PARSE_GATEWAY_ERROR");
  }

  const content = String(payload.content || "").trim();
  if (!content) {
    throw new Error("AI_CLOTH_PARSE_EMPTY_RESPONSE");
  }

  const parsed = extractJsonObject(content);
  const safety = parsed.safety_check || parsed.safetyCheck;
  if (arcAi && (!safety || typeof safety.allow !== "boolean")) {
    throw new Error("AI_CLOTH_PARSE_INVALID_RESULT");
  }
  const safetyCheck = normalizeSafetyCheck(safety);
  if (!safetyCheck.allow) {
    const reason = safetyCheck.reason || safetyCheck.issues[0] || "图片包含不符合上传要求的内容";
    throw new Error(`AI_CLOTH_PARSE_SAFETY_REJECTED:${reason}`);
  }

  return {
    safety_check: safetyCheck,
    cloth: normalizeCloth(parsed.cloth)
  };
}

// 环境自检：云函数的环境变量「按函数隔离」，只能各自自查，无法从外部统一读取。
// 密钥类只回「是否已配置 + 长度」，不回明文（本函数只涉及模型名，仍保持同一约定）。
function maskEnv(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    return { set: false, len: 0 };
  }
  const sensitive = /(_KEY|_SECRET|_TOKEN|_PASSWORD|_ID)$/.test(name);
  return sensitive
    ? { set: true, len: value.length, masked: true }
    : { set: true, len: value.length, value };
}

function buildEnvReport(names) {
  const env = {};
  const missing = [];
  names.forEach((name) => {
    const info = maskEnv(name);
    env[name] = info;
    if (!info.set) {
      missing.push(name);
    }
  });
  return { ok: missing.length === 0, missing, env };
}

async function resolveTransparentImageUrl(fileID) {
  const context = typeof cloud.getWXContext === "function" ? cloud.getWXContext() : {};
  if (String(context.SOURCE || "").split(",").pop().trim() !== "scf") {
    throw new Error("AI_CLOTH_PARSE_ARCAI_INTERNAL_ONLY");
  }
  if (!/^cloud:\/\/[^/]+\/wardrobe-transparent\/[a-z0-9_-]+\/[a-f0-9]{32}\.(?:png|webp)$/i.test(fileID)) {
    throw new Error("AI_CLOTH_PARSE_ARCAI_NO_TRANSPARENT_IMAGE");
  }
  let timer;
  try {
    const result = await Promise.race([
      cloud.getTempFileURL({ fileList: [fileID] }),
      new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error("AI_CLOTH_PARSE_ARCAI_TEMP_URL_TIMEOUT")), 5000);
      })
    ]);
    const file = (result.fileList || []).find((entry) => entry.fileID === fileID);
    const url = file && file.tempFileURL;
    if (typeof url !== "string" || !url.startsWith("https://")) {
      throw new Error("AI_CLOTH_PARSE_ARCAI_NO_TEMP_URL");
    }
    return url;
  } finally {
    clearTimeout(timer);
  }
}

exports.main = async (event = {}) => {
  const t0 = Date.now();
  try {
    // 云端测试调用：{ "action": "envCheck" }
    if (String(event.action || "").trim() === "envCheck") {
      return buildEnvReport(["WARDROBE_MODEL"]);
    }

    logStep("识别:开始", t0, null, event.fileID || event.fileId);
    const arcAi = event.purpose === "wardrobe-vision";
    const imageUrl = arcAi
      ? await resolveTransparentImageUrl(String(event.fileID || ""))
      : await resolveModelImageUrl(event);
    logStep("main:图片就绪(转 base64/URL)", t0);
    // event.timeoutMs：上层 worker 下发的单次封顶，透传给网关 chat；未传则不限制
    const timeoutMs = Math.max(0, parseInt(event.timeoutMs, 10) || 0);
    const result = await recognize(imageUrl, timeoutMs, arcAi);
    logStep("识别:成功", t0, null, event.fileID || event.fileId);
    return result;
  } catch (error) {
    logStep("识别:失败", t0, safeErrorText(error), event.fileID || event.fileId);
    if (event.purpose === "wardrobe-vision") {
      const message = safeErrorText(error);
      const code = message.match(/^(?:AI_CLOTH_PARSE|AI_GATEWAY)_[A-Z0-9_]+/);
      return { error: code ? code[0] : "AI_CLOTH_PARSE_FAILED" };
    }
    return {
      error: error.message || "AI_CLOTH_PARSE_FAILED",
      errorMessage: error.message || "",
      details: serializeError(error)
    };
  }
};
