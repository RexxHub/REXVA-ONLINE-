const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const levels = new Set(["JSS3", "SS3"]);
const subjects = new Set([
  "Mathematics", "English Language", "Basic Science", "Basic Technology", "Social Studies",
  "Civic Education", "Computer Studies", "Agricultural Science", "Business Studies", "Home Economics",
  "Physical and Health Education", "French", "Yoruba", "Igbo", "Hausa", "Biology", "Chemistry",
  "Physics", "Economics", "Government", "Literature in English", "Commerce", "Financial Accounting",
  "Geography", "Further Mathematics", "Christian Religious Studies", "Islamic Religious Studies",
  "Visual Arts", "Music"
]);
const questionSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          prompt: { type: "string" },
          choices: {
            type: "object",
            additionalProperties: false,
            properties: { A: { type: "string" }, B: { type: "string" }, C: { type: "string" }, D: { type: "string" } },
            required: ["A", "B", "C", "D"]
          },
          answer: { type: "string", enum: ["A", "B", "C", "D"] },
          explanation: { type: "string" }
        },
        required: ["prompt", "choices", "answer", "explanation"]
      }
    }
  },
  required: ["questions"]
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: corsHeaders });
const getEnv = name => Deno.env.get(name);

async function hashIp(ip, key) {
  const bytes = new TextEncoder().encode(`${key}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function validQuestion(q) {
  return Boolean(
    q && typeof q.prompt === "string" && q.prompt.trim().length > 0 && q.prompt.length <= 1200 &&
    q.choices && ["A", "B", "C", "D"].every(k => typeof q.choices[k] === "string" && q.choices[k].trim().length > 0 && q.choices[k].length <= 500) &&
    ["A", "B", "C", "D"].includes(q.answer) &&
    typeof q.explanation === "string" && q.explanation.trim().length > 0 && q.explanation.length <= 1200
  );
}
function validQuestions(questions, count) {
  return Array.isArray(questions) && questions.length === count && questions.every(validQuestion);
}

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "Method not allowed" });

  const supabaseUrl = getEnv("SUPABASE_URL")?.replace(/\/$/, "");
  const serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    console.error("Visitor exam generation is missing Supabase server configuration.");
    return json(503, { error: "Exam generation is not configured." });
  }

  let input;
  try { input = await request.json(); } catch { return json(400, { error: "Invalid JSON request." }); }
  const { level, subject, count } = input || {};
  if (!levels.has(level) || !subjects.has(subject) || ![10, 20, 40].includes(count)) {
    return json(400, { error: "Choose a supported class, subject, and question count." });
  }

  let offeringsResponse;
  try {
    offeringsResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/get_public_visitor_subjects`, {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: "{}"
    });
  } catch (error) {
    console.error("Visitor subject assignments could not be reached:", error);
    return json(503, { error: "Exam generation is temporarily unavailable." });
  }
  if (!offeringsResponse.ok) {
    console.error("Visitor subject assignments returned status:", offeringsResponse.status);
    return json(503, { error: "Exam generation is temporarily unavailable." });
  }
  let offerings;
  try { offerings = await offeringsResponse.json(); } catch (error) {
    console.error("Visitor subject assignments returned invalid data:", error);
    return json(503, { error: "Exam generation is temporarily unavailable." });
  }
  if (!Array.isArray(offerings) || !offerings.some(o =>
    o.level === level && typeof o.subject === "string" && o.subject.trim().toLowerCase() === subject.trim().toLowerCase()
  )) {
    return json(400, { error: "This class and subject are not currently assigned to an approved teacher." });
  }

  let poolResponse;
  try {
    poolResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/get_visitor_question_pool`, {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_level: level, p_subject: subject, p_count: count })
    });
  } catch (error) {
    console.error("Visitor question bank could not be reached:", error);
    return json(503, { error: "Exam generation is temporarily unavailable." });
  }
  if (!poolResponse.ok) {
    console.error("Visitor question bank returned status:", poolResponse.status);
    return json(503, { error: "Exam generation is temporarily unavailable." });
  }
  let bankRows;
  try { bankRows = await poolResponse.json(); } catch (error) {
    console.error("Visitor question bank returned invalid data:", error);
    return json(503, { error: "Exam generation is temporarily unavailable." });
  }
  if (!Array.isArray(bankRows)) {
    console.error("Visitor question bank returned an invalid response.");
    return json(503, { error: "Exam generation is temporarily unavailable." });
  }
  const teacherQuestions = bankRows.filter(validQuestion).map(q => ({ ...q, source: "teacher" }));
  const missingCount = count - teacherQuestions.length;
  const openAiKey = getEnv("OPENAI_API_KEY");
  if (missingCount > 0 && !openAiKey) {
    console.error("The approved question bank is short and the OpenAI key is not configured.");
    return json(503, { error: "More approved questions are needed before this exam can be generated." });
  }

  const forwarded = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
  const clientIp = forwarded.split(",")[0].trim() || "unknown";
  const ipHash = await hashIp(clientIp, serviceKey);
  let quotaResponse;
  try {
    quotaResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_visitor_exam_quota`, {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_ip_hash: ipHash, p_limit: 3 })
    });
  } catch (error) {
    console.error("Visitor exam quota service could not be reached:", error);
    return json(503, { error: "Exam generation is temporarily unavailable." });
  }
  if (!quotaResponse.ok) {
    console.error("Visitor exam quota service returned status:", quotaResponse.status);
    return json(503, { error: "Exam generation is temporarily unavailable." });
  }
  if (!(await quotaResponse.json())) {
    return json(429, { error: "Daily visitor exam limit reached." });
  }

  const gradeGuidance = level === "JSS3"
    ? "Align the difficulty and terminology with the Nigerian Basic Education curriculum for this junior level; do not present it as an official WAEC exam."
    : "Align the difficulty, syllabus coverage, and objective-question style with WAEC senior secondary expectations; these must be original practice questions, not official WAEC questions.";
  let aiQuestions = [];
  if (missingCount > 0) {
    let aiResponse;
    try {
      aiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${openAiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.8,
          max_completion_tokens: missingCount > 20 ? 7000 : missingCount > 10 ? 4000 : 2500,
          response_format: { type: "json_schema", json_schema: { name: "practice_exam", strict: true, schema: questionSchema } },
          messages: [
            { role: "system", content: "You create accurate, age-appropriate Nigerian secondary-school practice assessments. Write original questions. Never reproduce or claim to reproduce copyrighted or official examination questions. Return exactly the requested number of questions with one unambiguous answer and a concise explanation for each." },
            { role: "user", content: `Create exactly ${missingCount} varied multiple-choice practice questions for ${level} ${subject}. ${gradeGuidance} Each question must have four plausible options labelled A, B, C, and D, exactly one correct option, and a concise explanation. Vary the concepts and contexts; do not repeat the same question pattern. Return only the required structured data.` }
          ]
        })
      });
    } catch (error) {
      console.error("OpenAI request failed:", error);
      return json(502, { error: "Question generation failed. Please try again later." });
    }
    if (!aiResponse.ok) {
      console.error("OpenAI returned status:", aiResponse.status);
      return json(502, { error: "Question generation failed. Please try again later." });
    }

    try {
      const result = await aiResponse.json();
      aiQuestions = JSON.parse(result.choices?.[0]?.message?.content || "null")?.questions;
    } catch (error) {
      console.error("Could not parse the generated exam:", error);
      return json(502, { error: "Question generation returned an invalid response." });
    }
    if (!validQuestions(aiQuestions, missingCount)) {
      console.error("Generated exam failed output validation.");
      return json(502, { error: "Question generation returned an invalid response." });
    }
    aiQuestions = aiQuestions.map(q => ({ ...q, source: "ai" }));
  }
  const questions = [...teacherQuestions, ...aiQuestions];
  if (!validQuestions(questions, count)) {
    console.error("Combined visitor exam failed output validation.");
    return json(502, { error: "Question generation returned an invalid response." });
  }

  let savedResponse;
  try {
    savedResponse = await fetch(`${supabaseUrl}/rest/v1/visitor_exams?select=id`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({ level, subject, question_count: count, questions })
    });
  } catch (error) {
    console.error("Generated exam could not be saved:", error);
    return json(503, { error: "The generated exam could not be saved. Please try again later." });
  }
  if (!savedResponse.ok) {
    console.error("Generated exam save returned status:", savedResponse.status);
    return json(503, { error: "The generated exam could not be saved. Please try again later." });
  }
  const saved = await savedResponse.json();
  if (!Array.isArray(saved) || !saved[0]?.id) {
    console.error("Generated exam save returned no database ID.");
    return json(503, { error: "The generated exam could not be saved. Please try again later." });
  }
  return json(200, { examId: saved[0].id, level, subject, questions });
});
