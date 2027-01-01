import "dotenv/config";
import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import express from "express";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { z } from "zod";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

// -----------------------------------------------------------------------------
// Gemini SDK Clients (server-side only; User-Agent header set for telemetry)
// -----------------------------------------------------------------------------
const apiKey = process.env.GEMINI_API_KEY || "";

const ai = new GoogleGenAI({
  apiKey,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const decisionsAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const liveAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

function hasApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 5);
}

// -----------------------------------------------------------------------------
// Admin Authentication (Timing-safe scrypt hash verification, in-memory sessions)
// Demo credentials are documented ONLY in README.md and env placeholders.
// -----------------------------------------------------------------------------
const CONFIGURED_ADMIN_ID = (process.env.ADMIN_ID || "admin").trim();
const ADMIN_SALT = crypto.randomBytes(16).toString("hex");
const ADMIN_PASSWORD_RAW = process.env.ADMIN_PASSWORD || "admin123";
const ADMIN_PASSWORD_HASH = crypto.scryptSync(ADMIN_PASSWORD_RAW, ADMIN_SALT, 64);

interface ActiveSession {
  token: string;
  id: string;
  role: "admin";
  adminId: string;
  deviceLabel: string;
  userAgent: string;
  issuedAt: string;
  lastSeenAt: string;
  revoked: boolean;
}

const activeSessions = new Map<string, ActiveSession>();
const failedLoginEvents: Array<{ id: string; attemptedId: string; userAgent: string; timestamp: string }> = [];

function verifyAdminCredentials(adminId: string, password: string): boolean {
  const idMatch =
    adminId.length === CONFIGURED_ADMIN_ID.length &&
    crypto.timingSafeEqual(Buffer.from(adminId), Buffer.from(CONFIGURED_ADMIN_ID));
  const candidateHash = crypto.scryptSync(password, ADMIN_SALT, 64);
  const pwMatch = crypto.timingSafeEqual(candidateHash, ADMIN_PASSWORD_HASH);
  return idMatch && pwMatch;
}

function getBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  return header.slice(7).trim();
}

function requireAdminSession(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Admin session required." });
    return;
  }
  const session = activeSessions.get(token);
  if (!session || session.revoked) {
    res.status(401).json({ error: "Session expired or revoked." });
    return;
  }
  session.lastSeenAt = new Date().toISOString();
  next();
}

function detectDeviceLabel(ua: string): string {
  if (/Windows NT 10\.0/i.test(ua)) return "Windows 11 / 10 Browser";
  if (/Android/i.test(ua)) return "Android Device";
  if (/iPhone|iPad/i.test(ua)) return "iOS Device";
  if (/Mac OS X/i.test(ua)) return "macOS Browser";
  return "Web Browser";
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string; error?: { message?: string } };
  const status = typeof e?.status === "number" && e.status >= 400 && e.status < 600 ? e.status : 500;
  const rawMessage = e?.error?.message || e?.message || "Unexpected server error.";
  if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      message: "Gemini API key is invalid or missing permissions. Check Settings > Secrets.",
    };
  }
  if (/RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
    return {
      status: 429,
      message: "Gemini API quota exceeded. Please try again later or verify billing in Settings > Secrets.",
    };
  }
  return { status, message: rawMessage };
}

// -----------------------------------------------------------------------------
// Express App Setup
// -----------------------------------------------------------------------------
const app = express();
app.use(express.json({ limit: "12mb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, aiConfigured: hasApiKey() });
});

// Admin Login (fresh session token held strictly in client memory)
const loginSchema = z.object({
  id: z.string().min(1).max(64),
  password: z.string().min(1).max(128),
  surface: z.enum(["web", "apk"]).optional(),
});

app.post("/api/auth/admin-login", (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid login payload." });
    return;
  }
  const { id, password } = parsed.data;
  const ua = String(req.headers["user-agent"] || "Unknown Browser");

  if (!verifyAdminCredentials(id.trim(), password)) {
    failedLoginEvents.unshift({
      id: `fail-${Date.now()}`,
      attemptedId: id.trim().slice(0, 32),
      userAgent: detectDeviceLabel(ua),
      timestamp: new Date().toISOString(),
    });
    if (failedLoginEvents.length > 25) failedLoginEvents.pop();
    res.status(401).json({ error: "Invalid credentials." });
    return;
  }

  const token = crypto.randomBytes(32).toString("hex");
  const session: ActiveSession = {
    token,
    id: `sess-${crypto.randomUUID().slice(0, 8)}`,
    role: "admin",
    adminId: CONFIGURED_ADMIN_ID,
    deviceLabel: detectDeviceLabel(ua),
    userAgent: ua.slice(0, 160),
    issuedAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
    revoked: false,
  };
  activeSessions.set(token, session);

  res.json({
    token,
    session: {
      id: session.id,
      deviceLabel: session.deviceLabel,
      issuedAt: session.issuedAt,
      lastSeenAt: session.lastSeenAt,
    },
  });
});

app.post("/api/auth/logout", (req, res) => {
  const token = getBearerToken(req);
  if (token) {
    activeSessions.delete(token);
  }
  res.json({ ok: true });
});

app.get("/api/auth/sessions", requireAdminSession, (_req, res) => {
  const sessions = Array.from(activeSessions.values())
    .filter((s) => !s.revoked)
    .map((s) => ({
      id: s.id,
      deviceLabel: s.deviceLabel,
      issuedAt: s.issuedAt,
      lastSeenAt: s.lastSeenAt,
    }));
  res.json({ sessions, failedLogins: failedLoginEvents });
});

app.post("/api/auth/sessions/revoke", requireAdminSession, (req, res) => {
  const parsed = z.object({ sessionId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Missing sessionId." });
    return;
  }
  let revoked = false;
  for (const [key, sess] of activeSessions.entries()) {
    if (sess.id === parsed.data.sessionId) {
      sess.revoked = true;
      activeSessions.delete(key);
      revoked = true;
    }
  }
  res.json({ ok: true, revoked });
});

// -----------------------------------------------------------------------------
// AI Route 1: Sort, score & decide (Gemini Decision 2 via Decisions API)
// -----------------------------------------------------------------------------
const triageSchema = z.object({
  queueType: z.enum(["approval", "proof", "complaint"]),
  payload: z.record(z.string(), z.unknown()),
  imageDataUrl: z.string().optional(),
});

app.post("/api/ai/triage", requireAdminSession, async (req, res) => {
  if (!hasApiKey()) {
    res.status(503).json({ error: "GEMINI_API_KEY is not configured in Settings > Secrets." });
    return;
  }
  const parsed = triageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid triage request." });
    return;
  }

  const { queueType, payload, imageDataUrl } = parsed.data;
  const inputBlocks: Array<Record<string, unknown>> = [
    { type: "text", text: JSON.stringify({ queueType, record: payload }) + "\n" },
  ];

  if (imageDataUrl && imageDataUrl.startsWith("data:image/")) {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(imageDataUrl);
    if (match) {
      inputBlocks.push({
        type: "image",
        mime_type: match[1],
        data: match[2],
        resolution: "low",
      });
    }
  }

  const questionsByQueue: Record<string, Record<string, unknown>> = {
    approval: {
      looks_legitimate: {
        type: "noul",
        instructions:
          "Does this pending customer signup appear to be a genuine local retail/wholesale shop customer account based on the provided name and phone number?",
        criteria: {
          true_description: "Valid 10-digit Indian phone format and realistic customer name.",
          false_description: "Placeholder text, repeated digits, or suspicious malformed entry.",
        },
      },
      recommended_action: {
        type: "choice",
        instructions: "What triage action should the Admin review first for this signup?",
        criteria: {
          fast_approve: "Complete details; standard approval review.",
          verify_call: "Call the customer at the listed phone before approving.",
          hold_review: "Incomplete or unusual entry needing careful inspection.",
        },
      },
      completeness_score: {
        type: "score",
        instructions: "Rate how complete and trustworthy the customer registration details are.",
        criteria: [
          "Very weak or suspicious entry",
          "Partial details needing phone confirmation",
          "Good standard details ready for approval",
          "Strong complete record",
        ],
      },
    },
    proof: {
      shows_payment_receipt: {
        type: "noul",
        instructions:
          "If an image is attached, does it look like a legitimate bank/UPI payment confirmation screenshot rather than an unrelated or blank image? If no image is attached, evaluate the metadata note.",
      },
      recommended_action: {
        type: "choice",
        instructions: "What should the Admin do when checking this payment proof in the vault?",
        criteria: {
          match_bank_credit: "Cross-check amount against J&K Bank / UPI statement and approve.",
          request_clear_photo: "Image or reference looks unclear; ask customer to resend.",
          flag_manual_check: "Needs closer manual verification before posting to ledger.",
        },
      },
      clarity_score: {
        type: "score",
        instructions: "Rate the clarity and verification readiness of this payment proof submission.",
        criteria: [
          "Unreadable or missing critical info",
          "Partially readable, verify carefully",
          "Clear receipt ready for bank match",
          "Crystal clear and complete confirmation",
        ],
      },
    },
    complaint: {
      is_urgent: {
        type: "noul",
        instructions:
          "Does this complaint slip involve a billing amount discrepancy, wrong item entry, or urgent payment dispute that requires same-day shop owner attention?",
      },
      category: {
        type: "choice",
        instructions: "Which shop desk should handle this complaint slip?",
        criteria: {
          billing_check: "Amount, quantity, item deletion, or carried-forward balance question.",
          payment_sync: "Payment screenshot sent or cash/UPI entry not reflected.",
          delivery_item: "Item quality, missing delivery, or order timing query.",
          general_help: "App help, login, or other general enquiry.",
        },
      },
      urgency_score: {
        type: "score",
        instructions: "Rate the urgency of following up on this complaint slip.",
        criteria: [
          "Low: routine question, reply next day",
          "Normal: follow up during shop hours",
          "Elevated: balance or payment clarity needed today",
          "High: immediate owner call recommended",
        ],
      },
    },
  };

  try {
    const result = await decisionsAi.decisions.create({
      model: "gemini-decision-2",
      input: inputBlocks as never,
      questions: questionsByQueue[queueType] as never,
    });

    if (!result.answers) {
      res.status(400).json({
        error: "Decision model returned no answers (content may have been filtered).",
        feedback: result.prompt_feedback,
      });
      return;
    }

    res.json({
      queueType,
      answers: result.answers,
      model: "gemini-decision-2",
      evaluatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = extractErrorDetails(err);
    res.status(status).json({ error: message });
  }
});

// -----------------------------------------------------------------------------
// AI Route 2: Text-to-Speech (Gemini 3.8 Flash Lite TTS via audioAi v1beta)
// -----------------------------------------------------------------------------
const ttsSchema = z.object({
  text: z.string().min(1).max(1600),
  language: z.enum(["en", "ur"]).default("en"),
  voice: z.string().optional(),
});

app.post("/api/ai/tts", async (req, res) => {
  if (!hasApiKey()) {
    res.status(503).json({ error: "GEMINI_API_KEY is not configured in Settings > Secrets." });
    return;
  }
  const parsed = ttsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid TTS request." });
    return;
  }

  const { text, language, voice } = parsed.data;
  try {
    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "text",
          text,
          annotations: [
            {
              type: "speech_metadata",
              style:
                language === "ur"
                  ? "Warm, calm, clear everyday conversational Urdu merchant assistant speaking slowly so numbers are easy to understand."
                  : "Warm, calm, clear Indian English merchant assistant speaking steadily so rupee amounts are easy to understand.",
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language: language === "ur" ? "ur-PK" : "en-IN",
            voice: voice || (language === "ur" ? "Kore" : "Zephyr"),
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: "TTS service returned no audio data." });
      return;
    }

    // Unary output is already a complete WAV file (audio/wav, RIFF header, 24kHz mono 16-bit).
    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
      model: "gemini-3.8-flash-lite-tts",
    });
  } catch (err) {
    const { status, message } = extractErrorDetails(err);
    res.status(status).json({ error: message });
  }
});

// -----------------------------------------------------------------------------
// AI Route 3: Conversational EN <-> Urdu Text Translation (preserving 0-9 digits)
// -----------------------------------------------------------------------------
const translateSchema = z.object({
  text: z.string().min(1).max(2000),
  targetLanguage: z.enum(["en", "ur"]),
});

app.post("/api/ai/translate", async (req, res) => {
  if (!hasApiKey()) {
    res.status(503).json({ error: "GEMINI_API_KEY is not configured in Settings > Secrets." });
    return;
  }
  const parsed = translateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid translation request." });
    return;
  }

  const { text, targetLanguage } = parsed.data;
  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: text,
      system_instruction:
        targetLanguage === "ur"
          ? "Translate into simple, everyday conversational Urdu (avoid heavy literary Urdu). Strictly preserve ALL amounts (₹), quantities, dates, standard 0-9 digits, bank details (J&K Bank, 0256010100002634, JAKA0QAMMAR), and phone numbers (8899203177, 9086116055) exactly as written. Return only the translated text."
          : "Translate into clear, plain, everyday English. Strictly preserve ALL amounts (₹), quantities, dates, standard 0-9 digits, bank details (J&K Bank, 0256010100002634, JAKA0QAMMAR), and phone numbers (8899203177, 9086116055) exactly as written. Return only the translated text.",
      generation_config: { thinking_level: "low" },
      store: false,
    });
    res.json({ translatedText: interaction.output_text || "" });
  } catch (err) {
    const { status, message } = extractErrorDetails(err);
    res.status(status).json({ error: message });
  }
});

// -----------------------------------------------------------------------------
// AI Route 4: Background Gemini Intelligence (read-only advice, never mutates math)
// -----------------------------------------------------------------------------
const intelSchema = z.object({
  task: z.enum(["owner_digest", "duplicate_check", "item_note_clarity"]),
  context: z.record(z.string(), z.unknown()),
  language: z.enum(["en", "ur"]).default("en"),
});

app.post("/api/ai/intelligence", requireAdminSession, async (req, res) => {
  if (!hasApiKey()) {
    res.status(503).json({ error: "GEMINI_API_KEY is not configured in Settings > Secrets." });
    return;
  }
  const parsed = intelSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid intelligence request." });
    return;
  }

  const { task, context, language } = parsed.data;
  const sysPrompt = [
    "You are a read-only background ledger assistant for a traditional merchant udhaar ledger.",
    "STRICT EXCLUSIONS: NEVER mention, suggest, calculate, or reference GST, tax slabs, HSN codes, returns, exchanges, credit notes, inventory/stock deductions, interest, late fees, penalties, OTPs, or A4 PDF bills.",
    "NEVER alter, recalculate, or override manual item math or carried-forward balances.",
    "Keep all numbers, ₹ amounts, bank details, and phone numbers in standard 0-9 digits.",
    language === "ur"
      ? "Respond in simple everyday conversational Urdu."
      : "Respond in concise plain English.",
  ].join(" ");

  const taskInstruction: Record<string, string> = {
    owner_digest:
      "Summarize today's credit sales, cash/online collections, pending approvals, pending payment screenshots, and open complaints in 3-4 crisp action bullets for the evening report to 9086116055.",
    duplicate_check:
      "Compare the draft bill items and total against the customer's recent bills today. Report whether it looks like an accidental duplicate or a distinct order, with one short advisory sentence.",
    item_note_clarity:
      "Rewrite the item notes cleanly for a customer WhatsApp photo-bill while keeping exact units, quantities, and rates unchanged.",
  };

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: `${taskInstruction[task]}\n\nContext JSON:\n${JSON.stringify(context)}`,
      system_instruction: sysPrompt,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            headline: { type: "string" },
            advisoryNote: { type: "string" },
            highlights: { type: "array", items: { type: "string" } },
            cautionFlag: { type: "boolean" },
          },
          required: ["headline", "advisoryNote", "highlights", "cautionFlag"],
        },
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const raw = interaction.output_text?.trim() || "{}";
    const data = JSON.parse(raw);
    res.json({ task, result: data, model: "gemini-helium" });
  } catch (err) {
    const { status, message } = extractErrorDetails(err);
    res.status(status).json({ error: message });
  }
});

// -----------------------------------------------------------------------------
// AI Route 5: APK 24/7 Complaint & Help Chatbot (multi-turn stateless)
// -----------------------------------------------------------------------------
const chatSchema = z.object({
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(1500),
      })
    )
    .max(20),
  message: z.string().min(1).max(1500),
  language: z.enum(["en", "ur"]).default("en"),
  customerContext: z
    .object({
      name: z.string(),
      phone: z.string(),
      pendingBalance: z.number(),
      recentBillCount: z.number(),
      shopName: z.string(),
      primaryPhone: z.string(),
      secondaryPhone: z.string(),
    })
    .optional(),
});

app.post("/api/ai/chat", async (req, res) => {
  if (!hasApiKey()) {
    res.status(503).json({ error: "GEMINI_API_KEY is not configured in Settings > Secrets." });
    return;
  }
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid chat request." });
    return;
  }

  const { history, message, language, customerContext } = parsed.data;
  const shopName = customerContext?.shopName || "Bismillah Traders";
  const primaryPhone = customerContext?.primaryPhone || "8899203177";
  const secondaryPhone = customerContext?.secondaryPhone || "9086116055";

  const systemInstruction = [
    `You are the polite 24/7 Customer Support & Complaint Assistant inside the ${shopName} Android APK.`,
    customerContext
      ? `Current customer: ${customerContext.name} (${customerContext.phone}), current pending balance: ₹${customerContext.pendingBalance}, recent bills: ${customerContext.recentBillCount}.`
      : "",
    "Rules:",
    "- NEVER mention GST, tax, HSN, return/exchange policies, credit notes, stock/inventory, interest, late fees, OTP, or PDF invoices.",
    "- Remind customers that only item deletion (if mistakenly billed) is handled directly by the shop Admin.",
    `- Route urgent calls or WhatsApp enquiries to ${primaryPhone}, and owner escalations to ${secondaryPhone}.`,
    "- Keep ALL numbers, ₹ amounts, bank details (J&K Bank 0256010100002634, JAKA0QAMMAR), and phone numbers in standard 0-9 digits.",
    language === "ur"
      ? "- Reply in simple, warm, everyday conversational Urdu (no heavy literary words)."
      : "- Reply in simple, warm, everyday English.",
    "- When the customer describes an issue, wrong item, missing payment update, or complaint, set shouldCreateSlip=true and write a concise 1-sentence complaintSummary for the Admin dashboard.",
  ]
    .filter(Boolean)
    .join("\n");

  const conversationInput = [
    ...history.map((h) => ({
      type: h.role === "user" ? ("user_input" as const) : ("model_output" as const),
      content: [{ type: "text" as const, text: h.text }],
    })),
    {
      type: "user_input" as const,
      content: [{ type: "text" as const, text: message }],
    },
  ];

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: conversationInput,
      system_instruction: systemInstruction,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            reply: { type: "string" },
            shouldCreateSlip: { type: "boolean" },
            complaintSummary: { type: "string" },
            routePhone: { type: "string" },
          },
          required: ["reply", "shouldCreateSlip", "complaintSummary", "routePhone"],
        },
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const parsedReply = JSON.parse(interaction.output_text?.trim() || "{}");
    res.json({
      reply: parsedReply.reply || `Please contact our shop directly at ${primaryPhone}.`,
      shouldCreateSlip: Boolean(parsedReply.shouldCreateSlip),
      complaintSummary: parsedReply.complaintSummary || "",
      routePhone: parsedReply.routePhone || primaryPhone,
      model: "gemini-helium",
    });
  } catch (err) {
    const { status, message: errMsg } = extractErrorDetails(err);
    res.status(status).json({ error: errMsg });
  }
});

// -----------------------------------------------------------------------------
// Vite Middleware (dev) or Static Dist Serving (prod)
// -----------------------------------------------------------------------------
async function startServer() {
  const server = http.createServer(app);

  // WebSocket bridge for Live Speech-to-Speech Translation (gemini-4-live-translate)
  const wss = new WebSocketServer({ server, path: "/ws/translate" });

  wss.on("connection", async (clientWs: WebSocket, req) => {
    if (!hasApiKey()) {
      clientWs.send(
        JSON.stringify({
          error: "GEMINI_API_KEY is not configured in Settings > Secrets.",
        })
      );
      clientWs.close();
      return;
    }

    const url = new URL(req.url || "/ws/translate", "http://localhost");
    const targetLang = url.searchParams.get("target") === "en" ? "en" : "ur";

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    try {
      session = await liveAi.live.connect({
        model: "gemini-4-live-translate",
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode: targetLang,
            echoTargetLanguage: false,
          },
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: targetLang === "ur" ? "Kore" : "Zephyr" },
            },
          },
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ error: String(err) }));
            }
          },
        },
      });

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ ready: true, targetLanguage: targetLang }));
      }
    } catch (err) {
      const { message } = extractErrorDetails(err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: message }));
      }
      clientWs.close();
      return;
    }

    clientWs.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string };
        if (msg.audio && session) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
          });
        }
      } catch {
        // Ignore malformed frame
      }
    });

    clientWs.on("close", () => {
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname);
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build not found.");
      }
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Bismillah Ledger server listening on http://localhost:${PORT}`);
  });
}

startServer();
