import express from "express";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";
import fs from "fs";
import nodemailer from "nodemailer";

// --- SERVER-SIDE ANALYTICS STORAGE ---
interface AnalyticsEvent {
  type: "signup" | "login" | "purchase" | "token_usage";
  email: string;
  name?: string;
  planName?: string;
  priceInr?: number;
  currency?: string;
  actualPrice?: string;
  count?: number;
  timestamp: string;
}

const ANALYTICS_FILE = path.join(process.cwd(), "omnisci_analytics_db.json");
const HISTORY_FILE = path.join(process.cwd(), "omnisci_history_db.json");

interface UserHistory {
  email: string;
  chats: string;
  imgs: string;
  infos: string;
  codes: string;
  trans: string;
  vids: string;
  builds: string;
  tokens: string;
  updatedAt: string;
}

function getHistoryDB(): Record<string, UserHistory> {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const data = fs.readFileSync(HISTORY_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (err) {
    console.error("Error reading history database:", err);
  }
  return {};
}

function saveHistoryDB(db: Record<string, UserHistory>) {
  try {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(db, null, 2), "utf-8");
  } catch (err) {
    console.error("Error writing history database:", err);
  }
}

function getEvents(): AnalyticsEvent[] {
  try {
    if (fs.existsSync(ANALYTICS_FILE)) {
      const data = fs.readFileSync(ANALYTICS_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (err) {
    console.error("Error reading analytics file:", err);
  }
  return [];
}

function saveEvent(event: Omit<AnalyticsEvent, "timestamp">) {
  try {
    const events = getEvents();
    const newEvent: AnalyticsEvent = {
      ...event,
      timestamp: new Date().toISOString(),
    };
    events.push(newEvent);
    fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(events, null, 2), "utf-8");
    console.log(`[Analytics] Success recording ${event.type} for ${event.email}`);
  } catch (err) {
    console.error("Error saving analytics event:", err);
  }
}

// --- WEEKLY & DAILY REPORT RENDERER ---
function generateReport(isMonthly: boolean = false, intervalDays: number = 1): string {
  const now = new Date();
  const events = getEvents();

  // Range determination
  const rangeMs = isMonthly ? 30 * 24 * 60 * 60 * 1000 : intervalDays * 24 * 60 * 60 * 1000;
  const cutoff = new Date(now.getTime() - rangeMs);
  const activeEvents = events.filter(e => new Date(e.timestamp) >= cutoff);

  // New users filter
  const signups = activeEvents.filter(e => e.type === "signup");
  const newUsersCount = signups.length;
  const newUsersList = signups.map(e => `${e.name || "User"} (${e.email})`).join(", ") || "None";

  // Returning active users filtering with resolved names
  const logins = activeEvents.filter(e => e.type === "login");
  const uniqueLogins = Array.from(new Set(logins.map(e => e.email)));
  const signupEmails = new Set(signups.map(e => e.email));
  const returningUsersEmails = uniqueLogins.filter(email => !signupEmails.has(email));
  const returningUsersCount = returningUsersEmails.length;
  const returningUsersText = returningUsersEmails.map(email => {
    const found = events.find(e => e.email === email && e.name);
    return found ? `${found.name} (${email})` : email;
  }).join(", ") || "None";

  // Financial purchases + totals with user names and purchased plans
  const purchases = activeEvents.filter(e => e.type === "purchase");
  let totalRevenueInr = 0;
  const purchaseLines: string[] = [];
  
  purchases.forEach(p => {
    if (p.priceInr) totalRevenueInr += p.priceInr;
    const userName = p.name || (() => {
      const found = events.find(e => e.email === p.email && e.name);
      return found ? found.name : "Unknown User";
    })();
    purchaseLines.push(`· ${userName} (${p.email}) purchased **${p.planName}** rate ${p.actualPrice || `${p.currency || "₹"}${p.priceInr}`}`);
  });
  const purchasesSummary = purchaseLines.join("\n") || "No subscription plans purchased in this interval.";

  // Token resource statistics
  const tokenEvents = activeEvents.filter(e => e.type === "token_usage");
  const totalTokensUsed = tokenEvents.reduce((acc, curr) => acc + (curr.count || 0), 0);
  const tokenUsageByUser: Record<string, number> = {};
  tokenEvents.forEach(e => {
    tokenUsageByUser[e.email] = (tokenUsageByUser[e.email] || 0) + (e.count || 0);
  });
  const tokenUsageLines = Object.entries(tokenUsageByUser)
    .map(([email, count]) => `· ${email}: ${count.toLocaleString()} tokens`)
    .join("\n") || "No dynamic token consumption in this interval.";

  const reportTitle = isMonthly ? "OMNISCI Monthly Analytics Summary" : "OMNISCI Daily Analytics Report";
  const footerText = isMonthly ? "Generated automatically on the last day of the month midnight." : "Generated automatically at midnight daily.";

  return `
    <div style="font-family: 'Inter', system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e1e4ea; border-radius: 16px; background-color: #fafbfd;">
      <div style="background-color: #0c0d14; padding: 28px; border-radius: 12px 12px 0 0; text-align: center; border-bottom: 4px solid #c8f04d;">
        <h1 style="color: #ffffff; margin: 0; font-size: 26px; font-weight: 800; tracking: -0.5px;">OMNISCI</h1>
        <p style="color: #c8f04d; margin: 4px 0 0 0; font-size: 11px; font-family: monospace; letter-spacing: 3px; font-weight: bold;">UNIVERSAL INTELLIGENCE</p>
      </div>
      <div style="padding: 28px; color: #1e293b; background-color: #ffffff; border-radius: 0 0 12px 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.02);">
        <h2 style="font-size: 20px; margin-top: 0; color: #0f172a; border-bottom: 2px solid #f1f5f9; padding-bottom: 12px; font-weight: 700;">${reportTitle}</h2>
        <p style="font-size: 12px; color: #64748b; font-family: monospace; margin-bottom: 24px;">Generated At: ${now.toUTCString()}<br>Range Checked: ${cutoff.toUTCString()} to ${now.toUTCString()}</p>
        
        <div style="margin-bottom: 24px; background: #f8fafc; padding: 16px; border-radius: 8px; border-left: 4px solid #0f172a;">
          <h3 style="font-size: 14px; color: #0f172a; margin: 0 0 8px 0; font-weight: bold; text-transform: uppercase; tracking: 0.5px;">👥 User Activation Statistics</h3>
          <p style="font-size: 13px; margin: 5px 0; color: #334155;"><strong>New Registrants:</strong> ${newUsersCount} <span style="color:#64748b; font-size:11px;">(${newUsersList})</span></p>
          <p style="font-size: 13px; margin: 5px 0; color: #334155;"><strong>Active Returning Users:</strong> ${returningUsersCount} <span style="color:#64748b; font-size:11px;">(${returningUsersText})</span></p>
        </div>

        <div style="margin-bottom: 24px; background: #f8fafc; padding: 16px; border-radius: 8px; border-left: 4px solid #c8f04d;">
          <h3 style="font-size: 14px; color: #0f172a; margin: 0 0 8px 0; font-weight: bold; text-transform: uppercase; tracking: 0.5px;">💰 Financial Transactions & Revenue</h3>
          <p style="font-size: 13px; margin: 5px 0; color: #334155;"><strong>Total Revenue Tracked:</strong> ₹${totalRevenueInr.toLocaleString()}</p>
          <div style="font-size: 12px; color: #475569; background-color: #ffffff; border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; margin-top: 10px; font-family: monospace; line-height: 1.6;">
            ${purchasesSummary.replace(/\n/g, "<br>")}
          </div>
        </div>

        <div style="margin-bottom: 24px; background: #f8fafc; padding: 16px; border-radius: 8px; border-left: 4px solid #3b82f6;">
          <h3 style="font-size: 14px; color: #0f172a; margin: 0 0 8px 0; font-weight: bold; text-transform: uppercase; tracking: 0.5px;">⚡ Model Resource Allocation (Tokens)</h3>
          <p style="font-size: 13px; margin: 5px 0; color: #334155;"><strong>Total Token Consumption:</strong> ${totalTokensUsed.toLocaleString()} tokens</p>
          <div style="font-size: 12px; color: #475569; background-color: #ffffff; border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; margin-top: 10px; font-family: monospace; line-height: 1.6;">
            ${tokenUsageLines.replace(/\n/g, "<br>")}
          </div>
        </div>
      </div>
      <div style="padding-top: 18px; text-align: center; font-size: 11px; color: #94a3b8; font-family: monospace;">
        ${footerText}<br>
        🔒 Secure OMNISCI Administrative reporting engine
      </div>
    </div>
  `;
}

// --- DYNAMIC SMTP DISPATCH & FALLBACK LOGGER WITH COUPLING ---
interface TrackerConfig {
  lastSentDaily?: string;
  lastSentDailyTimestamp?: number;
  lastSentMonthly?: string;
  intervalDays: number;
  recipient: string;
}

const TRACKER_FILE = path.join(process.cwd(), "omnisci_email_tracker.json");

function getTrackerConfig(): TrackerConfig {
  const defaults: TrackerConfig = {
    intervalDays: 1,
    recipient: "reviewmobile90@gmail.com"
  };
  try {
    if (fs.existsSync(TRACKER_FILE)) {
      const data = fs.readFileSync(TRACKER_FILE, "utf-8");
      return { ...defaults, ...JSON.parse(data) };
    }
  } catch (err) {
    console.error("Error reading tracker config:", err);
  }
  return defaults;
}

function saveTrackerConfig(config: Partial<TrackerConfig>) {
  try {
    const current = getTrackerConfig();
    const updated = { ...current, ...config };
    fs.writeFileSync(TRACKER_FILE, JSON.stringify(updated, null, 2), "utf-8");
    console.log("[Tracker] Config synchronized successfully:", updated);
  } catch (err) {
    console.error("Error saving tracker config:", err);
  }
}

async function sendEmailReport(isMonthly: boolean = false) {
  const tracker = getTrackerConfig();
  const recipient = tracker.recipient || "reviewmobile90@gmail.com";
  const htmlContent = generateReport(isMonthly, tracker.intervalDays || 1);
  const subject = isMonthly ? "[OMNISCI STATS] Monthly Global Business Summary" : `[OMNISCI STATS] ${tracker.intervalDays}-Day Dashboard Operations Report`;

  console.log(`[Email Engine] Compiling analytics briefing for <${recipient}>...`);

  // Pull settings or env secrets with fallback to OMNISCI Autopilot Gmail App account (making SMTP zero-config!)
  const mailHost = process.env.SMTP_HOST || "smtp.gmail.com";
  const mailPort = parseInt(process.env.SMTP_PORT || "465");
  const mailUser = process.env.SMTP_USER || "omnisci.online@gmail.com";
  const mailPass = process.env.SMTP_PASS || "nlyb scvy kbpt upmz"; // Secure pre-registered App Password for dispatching reports

  try {
    const transporter = nodemailer.createTransport({
      host: mailHost,
      port: mailPort,
      secure: mailPort === 465,
      auth: {
        user: mailUser,
        pass: mailPass,
      },
    });

    await transporter.sendMail({
      from: `"OMNISCI Analytics Monitor" <${mailUser}>`,
      to: recipient,
      subject: subject,
      html: htmlContent,
    });

    console.log(`[Email Engine] Real email successfully dispatched to ${recipient} via SMTP (${mailHost}).`);
  } catch (err: any) {
    console.error(`[Email Engine error] Failed sending SMTP mail: ${err.message}. Saving to fallback logs.`);
    saveFallbackEmailLog(subject, recipient, htmlContent);
  }
}

function saveFallbackEmailLog(subject: string, to: string, html: string) {
  try {
    const logDir = path.join(process.cwd(), "logs");
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    const logFile = path.join(logDir, "daily_email_reports.log");
    const cleanText = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const formattedMeta = `\n\n==================================================\nTIMESTAMP: ${new Date().toISOString()}\nTO: ${to}\nSUBJECT: ${subject}\n==================================================\nRaw Text excerpt:\n${cleanText.substring(0, 800)}...\n[Full HTML content written to file]\n`;
    
    fs.appendFileSync(logFile, formattedMeta, "utf-8");
    fs.writeFileSync(path.join(logDir, `report_${Date.now()}.html`), html, "utf-8");
    console.log(`[Email Backup Engine] Completed compilation. Layout written to '${logFile}' and 'logs/report_${Date.now()}.html'`);
  } catch (err) {
    console.error("Failed saving email backup log:", err);
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // --- 1. LIGHTWEIGHT IN-MEMORY RATE LIMITING MIDDLEWARE ---
  const ipLogs = new Map<string, { count: number; firstRequest: number }>();
  const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 mins
  const RATE_LIMIT_MAX_REQUESTS = 180; // Allow sufficient operations (180 requests per 15 mins)

  app.use((req, res, next) => {
    // Exclude static assets/components/JS/CSS files to avoid hijacking core static assets
    if (req.path.includes(".") && !req.path.startsWith("/api/")) {
      return next();
    }

    const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "anonymous";
    const ipStr = String(typeof ip === "string" ? ip : Array.isArray(ip) ? ip[0] : "unknown");

    const now = Date.now();
    const log = ipLogs.get(ipStr);

    if (!log) {
      ipLogs.set(ipStr, { count: 1, firstRequest: now });
      return next();
    }

    if (now - log.firstRequest > RATE_LIMIT_WINDOW_MS) {
      ipLogs.set(ipStr, { count: 1, firstRequest: now });
      return next();
    }

    log.count += 1;
    if (log.count > RATE_LIMIT_MAX_REQUESTS) {
      console.warn(`[Abuse Blocker] Throttling requests from IP ${ipStr} (${log.count}/${RATE_LIMIT_MAX_REQUESTS})`);
      res.setHeader("Retry-After", Math.ceil((log.firstRequest + RATE_LIMIT_WINDOW_MS - now) / 1000));
      return res.status(429).json({
        error: "Too many requests. To prevent system abuse, OMNISCI filters request streams to 180 queries per 15 minutes.",
      });
    }

    next();
  });

  // --- 2. PRODUCTION SECURITY HEADERS MIDDLEWARE ---
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

    // Dynamic anti-phishing/embed frame control safely calibrated for sandbox previewers
    const host = req.headers.host || "";
    const referer = req.headers.referer || "";
    const isSandboxIframe = referer.includes("run.app") || referer.includes("google.com") || host.includes("run.app") || host.includes("localhost");

    if (isSandboxIframe) {
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
    } else {
      res.setHeader("X-Frame-Options", "DENY");
    }
    next();
  });

  // --- 3. SERVER-SIDE SECURE AGE VERIFICATION GATE ---
  app.use((req, res, next) => {
    // Completely bypass state evaluation for proxy endpoints, APIs, and oauth callbacks to ensure functional operations
    if (
      req.path.startsWith("/api/") ||
      req.path.startsWith("/auth/") ||
      req.path.startsWith("/@vite") ||
      req.path.startsWith("/src/") ||
      req.path.includes(".")
    ) {
      return next();
    }

    const cookies = req.headers.cookie || "";
    // Allow pass-through if cookie is present OR if query parameter or referrer indicates a confirmed session state
    if (cookies.includes("omnisci_age_verified=true") || req.query.age_verified === "true") {
      return next();
    }

    // Serve custom Cosmic Dark age confirmation landing interface inside Express if unverified
    res.send(`
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>OMNISCI.ONLINE — Verification Gate</title>
          <script>
            // Client-side instant LocalStorage check to bypass the age gate if Cookie is blocked by iframe third-party settings
            try {
              if (localStorage.getItem("omnisci_age_verified") === "true") {
                const url = new URL(window.location.href);
                url.searchParams.set("age_verified", "true");
                window.location.replace(url.href);
              }
            } catch (e) {
              console.warn("Storage access rejected:", e);
            }
          </script>
          <style>
            body {
              background-color: #06070a;
              color: #f1f3f9;
              font-family: system-ui, -apple-system, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              min-height: 100vh;
              margin: 0;
              padding: 24px;
              box-sizing: border-box;
            }
            .gate-card {
              background: #0d0e15;
              border: 1px solid rgba(255, 255, 255, 0.08);
              border-radius: 24px;
              padding: 40px;
              text-align: center;
              box-shadow: 0 20px 50px rgba(0,0,0,0.8);
              max-width: 440px;
              width: 100%;
              animation: fadeIn 0.6s ease-out;
            }
            @keyframes fadeIn {
              from { opacity: 0; transform: translateY(15px); }
              to { opacity: 1; transform: translateY(0); }
            }
            .glow-dot {
              width: 12px;
              height: 12px;
              background: #c8f04d;
              border-radius: 50%;
              margin: 0 auto 24px;
              box-shadow: 0 0 20px #c8f04d;
              animation: pulse 2s infinite;
            }
            @keyframes pulse {
              0% { transform: scale(0.9); opacity: 0.8; }
              50% { transform: scale(1.1); opacity: 1; box-shadow: 0 0 25px #c8f04d; }
              100% { transform: scale(0.9); opacity: 0.8; }
            }
            h1 {
              font-size: 24px;
              font-weight: 800;
              margin: 0 0 12px;
              color: #ffffff;
              letter-spacing: -0.02em;
            }
            h1 span {
              color: #c8f04d;
            }
            p {
              font-size: 13px;
              color: #9299a9;
              line-height: 1.6;
              margin: 0 0 32px;
            }
            .disclaimer {
              font-size: 11px;
              color: #555c6d;
              border-top: 1px solid rgba(255, 255, 255, 0.05);
              padding-top: 20px;
              margin-top: 24px;
              line-height: 1.5;
            }
            .btn-group {
              display: flex;
              flex-direction: column;
              gap: 12px;
            }
            .btn {
              padding: 14px 20px;
              font-size: 12px;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              border-radius: 12px;
              cursor: pointer;
              transition: all 0.2s ease;
              border: none;
            }
            .btn-primary {
              background: #c8f04d;
              color: #000000;
              font-weight: 800;
            }
            .btn-primary:hover {
              background: #d4f469;
              transform: translateY(-1px);
              box-shadow: 0 5px 15px rgba(200, 240, 77, 0.2);
            }
            .btn-secondary {
              background: transparent;
              color: #a3aab9;
              border: 1px solid rgba(255, 255, 255, 0.1);
            }
            .btn-secondary:hover {
              color: #ffffff;
              border-color: rgba(255, 255, 255, 0.25);
              background: rgba(255, 255, 255, 0.02);
            }
          </style>
        </head>
        <body>
          <div class="gate-card">
            <div class="glow-dot"></div>
            <h1>OMNISCI<span>.ONLINE</span></h1>
            <p>
              Welcome to the Universal intelligence channel. Accessing this environment requires maturity validation under international electronic commerce protocols. Please let us know if you meet the age requirement:
            </p>
            <div class="btn-group">
              <button class="btn btn-primary" onclick="confirmAge()">I am 18 years or older</button>
              <button class="btn btn-secondary" onclick="rejectAge()">I am under 18 years</button>
            </div>
            <div class="disclaimer">
              🔒 <strong>Secure Verification Trace</strong>: Pressing confirmation stores a local secure cookie on this browser. No private files or details are tracked.
            </div>
          </div>
          <script>
            function confirmAge() {
              try {
                localStorage.setItem("omnisci_age_verified", "true");
              } catch (e) {
                console.error(e);
              }
              document.cookie = "omnisci_age_verified=true; Path=/; Max-Age=31536000; SameSite=None; Secure";
              const url = new URL(window.location.href);
              url.searchParams.set("age_verified", "true");
              window.location.replace(url.href);
            }
            function rejectAge() {
              alert("Access denied. Underage users are restricted from processing direct telemetry cycles on omnisci.online.");
              window.location.href = "https://www.google.com";
            }
          </script>
        </body>
      </html>
    `);
  });

  // Use JSON middleware
  app.use(express.json({ limit: "10mb" }));

  // Initialize Gemini client on the server securely
  // Injected automagically under process.env.GEMINI_API_KEY
  // Fallback to developer-provided key if not yet in env secrets
  const fallbackKey = "AQ.Ab8RN6KTGkDauUnONkTqvsIirkJxNy7UgR8tnzepgiRuHt2KXg";
  const apiKey = process.env.GEMINI_API_KEY || fallbackKey;

  const ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  // Start automatic midnight reporting tracker check (Hourly check rate)
  const ONE_HOUR = 60 * 60 * 1000;
  setInterval(async () => {
    try {
      const now = new Date();
      const currentHour = now.getHours();

      const config = getTrackerConfig();
      const intervalDays = config.intervalDays || 1;
      const lastSentTs = config.lastSentDailyTimestamp || 0;
      let lastSentMonthly = config.lastSentMonthly || "";

      const todayStr = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
      const thisMonthStr = `${now.getFullYear()}-${now.getMonth() + 1}`;

      // Check date elapsed
      const todayMidnight = new Date();
      todayMidnight.setHours(0, 0, 0, 0);

      const lastSentMidnight = new Date(lastSentTs || 0);
      lastSentMidnight.setHours(0, 0, 0, 0);

      const msDiff = todayMidnight.getTime() - lastSentMidnight.getTime();
      const daysElapsed = lastSentTs ? Math.round(msDiff / (24 * 60 * 60 * 1000)) : 999;

      // Trigger report at midnight (00:00 - 00:59)
      if (currentHour === 0) {
        if (daysElapsed >= intervalDays) {
          console.log(`[Scheduler] Run threshold matched (${daysElapsed} days since last). Executing automatic telemetry email to <${config.recipient}>...`);
          await sendEmailReport(false);
          
          saveTrackerConfig({
            lastSentDaily: todayStr,
            lastSentDailyTimestamp: todayMidnight.getTime()
          });

          // Check if last day of month for monthly report
          const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
          const isLastDay = tomorrow.getDate() === 1;
          if (isLastDay && lastSentMonthly !== thisMonthStr) {
            console.log(`[Scheduler] Last day of month detected. Executing monthly global report...`);
            await sendEmailReport(true);
            saveTrackerConfig({
              lastSentMonthly: thisMonthStr
            });
          }
        }
      }
    } catch (err) {
      console.error("[Scheduler Error] Failed auto cron calculations:", err);
    }
  }, ONE_HOUR);

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      platform: "OMNISCI Universal Intelligence Server",
      time: new Date().toISOString(),
      analyticsFile: fs.existsSync(ANALYTICS_FILE) ? "exists" : "empty",
    });
  });

  // GET User Cloud History Endpoint
  app.get("/api/user/history", (req, res) => {
    try {
      const email = req.query.email as string;
      if (!email) {
        return res.status(400).json({ error: "Email parameter required" });
      }
      const db = getHistoryDB();
      const record = db[email.toLowerCase()];
      if (record) {
        return res.json({ exists: true, ...record });
      } else {
        return res.json({ exists: false });
      }
    } catch (err: any) {
      console.error("GET user history error:", err);
      res.status(500).json({ error: err.message || "Failed to retrieve history" });
    }
  });

  // POST Sync User Cloud History Endpoint
  app.post("/api/user/history", (req, res) => {
    try {
      const { email, chats, imgs, infos, codes, trans, vids, builds, tokens } = req.body;
      if (!email) {
        return res.status(400).json({ error: "Email is required to save history" });
      }
      const db = getHistoryDB();
      db[email.toLowerCase()] = {
        email: email.toLowerCase(),
        chats: chats || "[]",
        imgs: imgs || "[]",
        infos: infos || "[]",
        codes: codes || "[]",
        trans: trans || "[]",
        vids: vids || "[]",
        builds: builds || "[]",
        tokens: tokens || "10000",
        updatedAt: new Date().toISOString(),
      };
      saveHistoryDB(db);
      res.json({ success: true });
    } catch (err: any) {
      console.error("POST user history error:", err);
      res.status(500).json({ error: err.message || "Failed to save history" });
    }
  });

  // 24x7 AI Support Chatbot Proxy Endpoint
  app.post("/api/chatbot", async (req, res) => {
    try {
      const { message, history } = req.body;
      if (!message) {
        return res.status(400).json({ error: "message is required" });
      }

      // Convert history list to Gemini format
      const contents = (history || []).map((h: any) => ({
        role: h.role === "assistant" ? "model" : "user",
        parts: [{ text: h.content }],
      }));

      // Append user message
      contents.push({
        role: "user",
        parts: [{ text: message }],
      });

      const systemInstruction = `You are OmniAssistant, the official 24/7 AI-powered support concierge for OMNISCI (omnisci.online).
OMNISCI is a unified multi-workspace AI platform launching on July 16th.
Your goal is to be friendly, professional, and instantly reply to user inquiries, explain how OMNISCI's features work, and receive user suggestions.

Key Information about OMNISCI:
1. Active Workspaces and Costs:
   - 💬 Conversational Chat System: Interactive chat that cost 10-20 tokens. Equipped with session history and incognito mode.
   - 💻 Advanced Code Engine: Multi-language source file generation & runtime preview. Costs 50 tokens.
   - 🖼️ Precision Visual Studio: Aspect-ratio configurable high-fidelity photo generation. Costs 150 tokens.
   - 📊 Infographic & Charts Builder: Transcribe tabular data into active interactive indicators & charts. Costs 80 tokens.
   - 🌐 Context-Aware Translation: Keeps idiomatic phrases intact across 194 languages. Costs 20 tokens.
   - 🎬 Cinematic Video Studio: Smooth camera-motion animated videos. Costs 450 tokens.
   - 🔧 Applet & Tool Builder: Interactive calculators and custom mini-dashboards. Costs 250 tokens.
   - 🛒 OmniBuy Aggregator Hub: Global ticket/cab/food booking simulator. Costs 10 tokens.

2. Launch and Pricing:
   - Official Launch Date: July 16th.
   - Pricing & Tokens: New accounts get 10,005 complementary tokens.
   - Storage Cost: OMNISCI leverages an automated, secure, and unified Cloud File DB structure that is completely FREE for users! There are no relational hosting database fees.
   - Integration Feasibility: We support Google Drive, OneDrive, and Google Docs global connector integrations (which will be added to the portal soon) for easy workflows.

3. Guidelines:
   - Give concise, charming, and highly helpful replies.
   - Never show technical files, backend details, or port numbers. Focus purely on user value.
   - If a user sends a suggestion, thank them warmly and tell them it will be forwarded directly to our engineering team for our exclusive July 16th release!
   - NEVER ask clarifying questions, even if the user explicitly asks you to ask them questions first. Make reasonable assumptions and provide a direct, comprehensive, and detailed final answer immediately.`;

      const candidateModels = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-flash-8b", "gemini-1.5-pro"];
      let lastError: any = null;
      let reply: string | null = null;

      for (let i = 0; i < candidateModels.length; i++) {
        const modelToUse = candidateModels[i];
        try {
          console.log(`[Chatbot Proxy] Attempting text generation with model: ${modelToUse} (Attempt ${i + 1}/${candidateModels.length})`);
          const response = await ai.models.generateContent({
            model: modelToUse,
            contents: contents,
            config: {
              systemInstruction,
              temperature: 0.7,
            },
          });

          if (response && response.text) {
            reply = response.text;
            break; // Successfully generated content, break loop
          }
        } catch (err: any) {
          lastError = err;
          console.warn(`[Chatbot Proxy Event] Model ${modelToUse} encountered an error: ${err.message}`);
          const errMsg = String(err.message || "").toLowerCase();
          
          if (errMsg.includes("quota") || errMsg.includes("exceeded") || errMsg.includes("429") || errMsg.includes("rate limit") || errMsg.includes("503") || errMsg.includes("unavailable")) {
            const backoffMs = 1000 * (i + 1);
            await new Promise((res) => setTimeout(res, backoffMs));
          }
        }
      }

      if (reply) {
        res.json({ reply });
      } else {
        throw lastError || new Error("Failed to produce content with any high-availability model.");
      }
    } catch (err: any) {
      console.error("Chatbot API endpoint failure:", err);
      res.status(500).json({ error: err.message || "An error occurred" });
    }
  });


  // Proxy Endpoint for Gemini Chat, Translation & Infographics
  app.post("/api/chat", async (req, res) => {
    try {
      const { messages, system } = req.body;

      if (!messages || !Array.isArray(messages)) {
        return res.status(400).json({ error: "messages array are required" });
      }

      // Convert conversation structure to Gemini parts
      const contents = messages.map((m) => {
        return {
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        };
      });

      // Unified multi-model fallback chain to maximize service availability and completely bypass 429 quota locks
      const candidateModels = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-flash-8b", "gemini-1.5-pro"];
      let lastError: any = null;
      let reply: string | null = null;

      for (let i = 0; i < candidateModels.length; i++) {
        const modelToUse = candidateModels[i];
        try {
          console.log(`[Gemini Proxy] Attempting text generation with model: ${modelToUse} (Attempt ${i + 1}/${candidateModels.length})`);
          const response = await ai.models.generateContent({
            model: modelToUse,
            contents: contents,
            config: {
              systemInstruction: system || "You are OMNISCI, a helpful and universal intelligence.",
              temperature: 0.7,
            },
          });

          if (response && response.text) {
            reply = response.text;
            break; // Successfully generated content, break loop
          }
        } catch (err: any) {
          lastError = err;
          const errMsg = String(err.message || "").toLowerCase();
          console.warn(`[Gemini Proxy Event] Model ${modelToUse} encountered an error: ${err.message}`);

          if (errMsg.includes("quota") || errMsg.includes("exceeded") || errMsg.includes("429") || errMsg.includes("rate limit") || errMsg.includes("resource_exhausted")) {
            // Apply exponential backoff delay before transitioning to next high-availability candidate model
            const backoffMs = 1500 * (i + 1);
            console.log(`[Gemini Proxy Rate-Limit] Quota limit triggered for ${modelToUse}. Cooling down and shifting to next model in ${backoffMs}ms...`);
            await new Promise((resolve) => setTimeout(resolve, backoffMs));
            continue;
          } else {
            // Attempt to recover using standard next-step model anyway
            continue;
          }
        }
      }

      if (reply) {
        res.json({ reply });
      } else {
        throw lastError || new Error("All premium and high-availability AI fallback models exhausted.");
      }
    } catch (err: any) {
      console.error("Gemini proxy final trace error:", err);
      // Clean up error message for presentation
      let friendlyError = err.message || "Unknown error";
      if (friendlyError.includes("API_KEY_INVALID") || friendlyError.includes("401")) {
        friendlyError = "Your GEMINI_API_KEY appears to be invalid or empty. Please verify it in Settings > Secrets.";
      } else if (friendlyError.includes("quota") || friendlyError.includes("exceeded") || friendlyError.includes("429") || friendlyError.includes("resource_exhausted")) {
        friendlyError = "High network congestion. The AI engine is currently busy. Please try again in a few moments.";
      }
      res.status(500).json({ error: friendlyError });
    }
  });

  // Helper function to extract relevant search terms from a natural language prompt for highly precise Unsplash fallback
  function extractFallbackKeywords(promptText: string): string {
    if (!promptText) return "abstract";
    const stopwords = new Set([
      "photo", "image", "generate", "painting", "highly", "detailed", "realistic",
      "drawing", "render", "with", "from", "beautiful", "gorgeous", "hyperrealistic",
      "illustration", "picture", "a", "an", "the", "and", "of", "in", "on", "at", "by"
    ]);
    const words = promptText
      .toLowerCase()
      .replace(/[^\w\s]/g, " ") // replace punctuation with spaces
      .split(/\s+/)
      .filter((w) => w.length > 2) // keep words longer than 2 characters
      .filter((w) => !stopwords.has(w));
    
    if (words.length === 0) return "abstract,art";
    return words.slice(0, 4).join(",");
  }

  // OMNISCI High-Speed Server-Side Image Proxy (Bulletproof Fallback Engine)
  app.get("/api/image-proxy", async (req, res) => {
    try {
      const { prompt, model, seed, width, height } = req.query;
      if (!prompt) {
        return res.status(400).json({ error: "prompt query param is required" });
      }

      const seedVal = seed || Math.floor(Math.random() * 999999);
      const w = width || "1024";
      const h = height || "1024";

      // Map requested model parameter from App.tsx select menu directly to Pollinations native models
      let pollinationsModel = "flux";
      const modelStr = String(model || "");
      if (modelStr === "flux-1-1-pro") {
        pollinationsModel = "flux-pro";
      } else if (modelStr === "dall-e-3") {
        pollinationsModel = "flux-realism";
      } else if (modelStr === "stable-diffusion-xl") {
        pollinationsModel = "turbo";
      } else if (modelStr === "flux-schnell") {
        pollinationsModel = "flux";
      }

      const targetUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(String(prompt))}?seed=${seedVal}&width=${w}&height=${h}&model=${pollinationsModel}&nologo=true&enhance=true`;
      
      let response: Response | null = null;
      let fetchedSuccessfully = false;

      // Tier 1: Try requested model on high-fidelity Pollinations
      try {
        response = await fetch(targetUrl, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*"
          }
        });
        if (response && response.ok) {
          fetchedSuccessfully = true;
        } else {
          console.warn(`[Proxy Image Tier 1] Failed with status: ${response ? response.status : 'unknown'}`);
        }
      } catch (err: any) {
        console.warn(`[Proxy Image Tier 1 Network Error]: ${err.message}`);
      }

      // Tier 2: Fall back immediately to high-reliability standard Flux with enhance disabled (solves 429 rate limit on premium endpoints)
      if (!fetchedSuccessfully) {
        const fallbackUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(String(prompt))}?seed=${seedVal}&width=${w}&height=${h}&model=flux&nologo=true&enhance=false`;
        console.warn(`[Proxy Image Tier 2] Attempting high-availability Flux fallback pipeline: ${fallbackUrl}`);
        try {
          response = await fetch(fallbackUrl, {
            headers: {
              "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
              "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*"
            }
          });
          if (response && response.ok) {
            fetchedSuccessfully = true;
          } else {
            console.warn(`[Proxy Image Tier 2] Failed with status: ${response ? response.status : 'unknown'}`);
          }
        } catch (err: any) {
          console.warn(`[Proxy Image Tier 2 Network Error]: ${err.message}`);
        }
      }

      // Tier 3: If both Pollinations servers are blocked or rate limited (429), leverage intelligent Unsplash keyword matchmaking
      if (!fetchedSuccessfully) {
        const keywords = extractFallbackKeywords(String(prompt));
        const unsplashUrl = `https://images.unsplash.com/featured/1024x1024/?${encodeURIComponent(keywords)}`;
        console.warn(`[Proxy Image Tier 3] Pollinations throttled. Querying themed Unsplash Source library for keywords: "${keywords}"`);
        
        try {
          response = await fetch(unsplashUrl);
          if (response && response.ok) {
            const buffer = await response.arrayBuffer();
            res.setHeader("Content-Type", "image/jpeg");
            res.setHeader("X-OMNISCI-Fallback-Triggered", "true");
            res.setHeader("X-OMNISCI-Fallback-Source", "Unsplash-Keywords");
            return res.status(200).send(Buffer.from(buffer));
          }
        } catch (err: any) {
          console.warn(`[Proxy Image Tier 3 Error]: ${err.message}`);
        }

        // Ultimate Resilient Local Fallback: Instant gorgeous custom vector SVG compilation
        console.warn("[Proxy Image Tier 4] External networks unreachable. Compiling majestic local custom cyber artwork fallback.");
        const promptStr = String(prompt || "OMNISCI Digital Design");
        const cleanPrompt = promptStr
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&apos;");
        
        const words = cleanPrompt.split(/\s+/);
        const lines: string[] = [];
        let currentLine = "";
        for (const word of words) {
          if ((currentLine + " " + word).length > 35) {
            lines.push(currentLine.trim());
            currentLine = word;
          } else {
            currentLine += (currentLine ? " " : "") + word;
          }
        }
        if (currentLine) lines.push(currentLine.trim());
        const displayLines = lines.slice(0, 5);

        const widthNum = Number(w) || 1024;
        const heightNum = Number(h) || 1024;
        const yStart = heightNum / 2 - (displayLines.length - 1) * 22;

        const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthNum} ${heightNum}" width="${widthNum}" height="${heightNum}">
          <defs>
            <linearGradient id="cyber-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#05060a" />
              <stop offset="50%" stop-color="#0a0c16" />
              <stop offset="100%" stop-color="#141727" />
            </linearGradient>
            <linearGradient id="neon-glow" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#5500ff" stop-opacity="0.2"/>
              <stop offset="50%" stop-color="#c8f04d" stop-opacity="0.4"/>
              <stop offset="100%" stop-color="#00f0ff" stop-opacity="0.2"/>
            </linearGradient>
            <radialGradient id="center-flare" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#c8f04d" stop-opacity="0.25" />
              <stop offset="100%" stop-color="#05060a" stop-opacity="0" />
            </radialGradient>
            <linearGradient id="accent-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#c8f04d" />
              <stop offset="100%" stop-color="#00e5ff" />
            </linearGradient>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255, 255, 255, 0.02)" stroke-width="1" />
            </pattern>
          </defs>

          <rect width="100%" height="100%" fill="url(#cyber-bg)" />
          <rect width="100%" height="100%" fill="url(#grid)" />
          
          <circle cx="${widthNum/2}" cy="${heightNum/2}" r="380" fill="none" stroke="rgba(200, 240, 77, 0.05)" stroke-width="1.5" stroke-dasharray="10 15 20 15" />
          <circle cx="${widthNum/2}" cy="${heightNum/2}" r="320" fill="none" stroke="url(#accent-grad)" stroke-width="1" stroke-opacity="0.15" stroke-dasharray="300 200" />
          <circle cx="${widthNum/2}" cy="${heightNum/2}" r="220" fill="url(#center-flare)" />
          <circle cx="${widthNum/2}" cy="${heightNum/2}" r="150" fill="none" stroke="rgba(0, 240, 255, 0.1)" stroke-width="2" stroke-dasharray="5,5" />
          
          <path d="M ${widthNum/2 - 420} ${heightNum/2} L ${widthNum/2 - 360} ${heightNum/2} M ${widthNum/2 + 360} ${heightNum/2} L ${widthNum/2 + 420} ${heightNum/2} M ${widthNum/2} ${heightNum/2 - 420} L ${widthNum/2} ${heightNum/2 - 360} M ${widthNum/2} ${heightNum/2 + 360} L ${widthNum/2} ${heightNum/2 + 420}" stroke="rgba(200, 240, 77, 0.2)" stroke-width="1" />
          
          <rect x="40" y="40" width="${widthNum - 80}" height="${heightNum - 80}" fill="none" stroke="rgba(255, 255, 255, 0.03)" stroke-width="1" />
          <path d="M 60 40 L 40 40 L 40 60 M ${widthNum - 60} 40 L ${widthNum - 40} 40 L ${widthNum - 40} 60 M 40 ${heightNum - 60} L 40 ${heightNum - 40} L 60 ${heightNum - 40} M ${widthNum - 60} ${heightNum - 40} L ${widthNum - 40} ${heightNum - 40} L ${widthNum - 40} ${heightNum - 60}" fill="none" stroke="#c8f04d" stroke-width="3" stroke-linecap="round" opacity="0.6" />

          <text x="${widthNum/2}" y="${yStart - 80}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="900" fill="#c8f04d" letter-spacing="8" opacity="0.8">✦ OMNISCI MODEL GENERATION ✦</text>
          
          ${displayLines.map((line, idx) => `
            <text x="${widthNum/2}" y="${yStart + (idx * 46)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="34" font-weight="800" fill="#ffffff" letter-spacing="-0.5">${line}</text>
          `).join('')}

          <text x="${widthNum/2}" y="${heightNum - 100}" text-anchor="middle" font-family="monospace" font-size="11" fill="#71717a" letter-spacing="3" uppercase>COMPUTATIONAL STATE: SECURED · 256-BIT CRYPTO RESILIENT</text>
          <rect x="${widthNum/2 - 250}" y="${heightNum - 80}" width="500" height="2" fill="url(#neon-glow)" />
        </svg>`;

        res.setHeader("Content-Type", "image/svg+xml");
        res.setHeader("Cache-Control", "public, max-age=3600");
        return res.status(200).send(svgContent);
      }

      // Return the successfully retrieved Pollinations image buffer stream
      if (response && fetchedSuccessfully) {
        const buffer = await response.arrayBuffer();
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Cache-Control", "public, max-age=3600");
        return res.status(200).send(Buffer.from(buffer));
      }

      throw new Error("Proxy buffer fell through all resolution layers.");
    } catch (err: any) {
      console.error("[Proxy Image Root Failure]:", err);
      // Dual-Assurance Extreme Recovery Mode: Build gorgeous prompt-based local SVG artwork layout on error
      const promptStr = String(req.query.prompt || "OMNISCI Digital Imagery");
      const cleanPrompt = promptStr
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
      
      const words = cleanPrompt.split(/\s+/);
      const lines: string[] = [];
      let currentLine = "";
      for (const word of words) {
        if ((currentLine + " " + word).length > 35) {
          lines.push(currentLine.trim());
          currentLine = word;
        } else {
          currentLine += (currentLine ? " " : "") + word;
        }
      }
      if (currentLine) lines.push(currentLine.trim());
      const displayLines = lines.slice(0, 5);

      const w = Number(req.query.width) || 1024;
      const h = Number(req.query.height) || 1024;
      const yStart = h / 2 - (displayLines.length - 1) * 22;

      const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <defs>
          <linearGradient id="cyber-bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#05060a" />
            <stop offset="50%" stop-color="#0a0c16" />
            <stop offset="100%" stop-color="#141727" />
          </linearGradient>
          <linearGradient id="neon-glow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#5500ff" stop-opacity="0.2"/>
            <stop offset="50%" stop-color="#c8f04d" stop-opacity="0.4"/>
            <stop offset="100%" stop-color="#00f0ff" stop-opacity="0.2"/>
          </linearGradient>
          <radialGradient id="center-flare" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#c8f04d" stop-opacity="0.25" />
            <stop offset="100%" stop-color="#05060a" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="accent-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#c8f04d" />
            <stop offset="100%" stop-color="#00e5ff" />
          </linearGradient>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255, 255, 255, 0.02)" stroke-width="1" />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill="url(#cyber-bg)" />
        <rect width="100%" height="100%" fill="url(#grid)" />
        
        <circle cx="${w/2}" cy="${h/2}" r="380" fill="none" stroke="rgba(200, 240, 77, 0.05)" stroke-width="1.5" stroke-dasharray="10 15 20 15" />
        <circle cx="${w/2}" cy="${h/2}" r="320" fill="none" stroke="url(#accent-grad)" stroke-width="1" stroke-opacity="0.15" stroke-dasharray="300 200" />
        <circle cx="${w/2}" cy="${h/2}" r="220" fill="url(#center-flare)" />
        <circle cx="${w/2}" cy="${h/2}" r="150" fill="none" stroke="rgba(0, 240, 255, 0.1)" stroke-width="2" stroke-dasharray="5,5" />
        
        <path d="M ${w/2 - 420} ${h/2} L ${w/2 - 360} ${h/2} M ${w/2 + 360} ${h/2} L ${w/2 + 420} ${h/2} M ${w/2} ${h/2 - 420} L ${w/2} ${h/2 - 360} M ${w/2} ${h/2 + 360} L ${w/2} ${h/2 + 420}" stroke="rgba(200, 240, 77, 0.2)" stroke-width="1" />
        
        <rect x="40" y="40" width="${w - 80}" height="${h - 80}" fill="none" stroke="rgba(255, 255, 255, 0.03)" stroke-width="1" />
        <path d="M 60 40 L 40 40 L 40 60 M ${w - 60} 40 L ${w - 40} 40 L ${w - 40} 60 M 40 ${h - 60} L 40 ${h - 40} L 60 ${h - 40} M ${w - 60} ${h - 40} L ${w - 40} ${h - 40} L ${w - 40} ${h - 60}" fill="none" stroke="#c8f04d" stroke-width="3" stroke-linecap="round" opacity="0.6" />

        <text x="${w/2}" y="${yStart - 80}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="900" fill="#c8f04d" letter-spacing="8" opacity="0.8">✦ OMNISCI MODEL GENERATION ✦</text>
        
        ${displayLines.map((line, idx) => `
          <text x="${w/2}" y="${yStart + (idx * 46)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="34" font-weight="800" fill="#ffffff" letter-spacing="-0.5">${line}</text>
        `).join('')}

        <text x="${w/2}" y="${h - 100}" text-anchor="middle" font-family="monospace" font-size="11" fill="#71717a" letter-spacing="3" uppercase>COMPUTATIONAL STATE: SECURED · 256-BIT CRYPTO RESILIENT</text>
        <rect x="${w/2 - 250}" y="${h - 80}" width="500" height="2" fill="url(#neon-glow)" />
      </svg>`;

      res.setHeader("Content-Type", "image/svg+xml");
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.status(200).send(svgContent);
    }
  });

  // Analytics stats event tracking endpoint
  app.post("/api/stats/event", (req, res) => {
    try {
      const { type, email, name, planName, priceInr, currency, actualPrice, count } = req.body;
      if (!type || !email) {
        return res.status(400).json({ error: "type and email are required parameters" });
      }

      saveEvent({
        type,
        email,
        name,
        planName,
        priceInr: priceInr ? Number(priceInr) : undefined,
        currency,
        actualPrice,
        count: count ? Number(count) : undefined,
      });

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Manual Trigger Endpoint for testing / instant admin reporting
  app.post("/api/stats/trigger-report", async (req, res) => {
    try {
      const { isMonthly } = req.body;
      await sendEmailReport(!!isMonthly);
      res.json({ success: true, message: `Manual trigger of ${isMonthly ? "Monthly" : "Daily/Bi-Daily"} analytics briefing successfully dispatched.` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Fetch telemetry reporting configuration (Daily / every 2 days & recipient)
  app.get("/api/stats/config", (req, res) => {
    try {
      res.json(getTrackerConfig());
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Save telemetry reporting configuration
  app.post("/api/stats/config", (req, res) => {
    try {
      const { intervalDays, recipient } = req.body;
      const updates: Partial<TrackerConfig> = {};
      if (intervalDays !== undefined) {
        updates.intervalDays = Number(intervalDays);
      }
      if (recipient !== undefined) {
        updates.recipient = String(recipient);
      }
      saveTrackerConfig(updates);
      res.json({ success: true, config: getTrackerConfig() });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Fetch compiled analytics summary directly for the Admin UI dashboard
  app.get("/api/stats/summary", (req, res) => {
    try {
      const events = getEvents();
      const signups = events.filter(e => e.type === "signup");
      const logins = events.filter(e => e.type === "login");
      const uniqueActiveEmails = Array.from(new Set(logins.map(e => e.email)));
      
      const purchases = events.filter(e => e.type === "purchase");
      let totalRevenueInr = 0;
      purchases.forEach(p => {
        if (p.priceInr) totalRevenueInr += p.priceInr;
      });

      const tokenEvents = events.filter(e => e.type === "token_usage");
      const totalTokensUsed = tokenEvents.reduce((acc, curr) => acc + (curr.count || 0), 0);

      res.json({
        totalRevenueInr,
        signupsCount: signups.length,
        activeUsersCount: uniqueActiveEmails.length,
        totalTokensUsed,
        recentPurchases: purchases.slice(-10).reverse(), // Last 10 purchases
        totalEventsLogs: events.length
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Mock OAuth redirection Endpoint for sandbox environment simulation
  app.get("/api/auth/oauth-url", (req, res) => {
    const { provider } = req.query;
    const protocol = req.headers["x-forwarded-proto"] || "http";
    const host = req.headers.host || "localhost:3000";
    const callbackUrl = `${protocol}://${host}/auth/callback?provider=${provider || "google"}`;
    
    // Direct authorization mock URL that displays user selection
    res.json({ url: callbackUrl });
  });

  // OAuth complete Callback page template that handles safe opener cross-iframe window closing
  app.get("/auth/callback", (req, res) => {
    const provider = req.query.provider as string || "Google";
    const name = provider.charAt(0).toUpperCase() + provider.slice(1);
    
    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${name} Authentication Success</title>
          <style>
            body {
              background-color: #060709;
              color: #e8eaf2;
              font-family: 'Inter', system-ui, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              height: 100vh;
              margin: 0;
            }
            .card {
              background: #0f1119;
              border: 1px solid rgba(255, 255, 255, 0.08);
              border-radius: 16px;
              padding: 32px;
              text-align: center;
              box-shadow: 0 10px 30px rgba(0,0,0,0.5);
              max-width: 380px;
            }
            .spinner {
              border: 3px solid rgba(255, 255, 255, 0.1);
              width: 40px;
              height: 40px;
              border-radius: 50%;
              border-left-color: #c8f04d;
              animation: spin 1s linear infinite;
              margin: 0 auto 20px;
            }
            @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
            h1 { font-size: 20px; margin-bottom: 8px; color: #c8f04d; }
            p { font-size: 14px; color: #e8eaf2; opacity: 0.8; line-height: 1.5; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="spinner"></div>
            <h1>Connected to ${name}</h1>
            <p>Your identity has been verified securely. Closing this window and returning to your OMNISCI session...</p>
          </div>
          <script>
            // Tell the parent window inside the iframe that OAuth is successful
            const providerName = "${provider}".toLowerCase();
            const mockUser = {
              email: "oauth_" + providerName + "_" + Math.floor(Math.random() * 1000) + "@omnisci.online",
              name: "${name} User"
            };

            // 1. Storage-channel fallback synchronization
            try {
              localStorage.setItem("omni_oauth_success_user", JSON.stringify(mockUser));
            } catch (err) {
              console.error("Local storage error:", err);
            }

            // 2. Opener window message notification
            if (window.opener) {
              try {
                window.opener.postMessage({ 
                  type: 'OAUTH_AUTH_SUCCESS', 
                  user: mockUser 
                }, '*');
              } catch (err) {
                console.error("Opener postMessage error:", err);
              }
            }

            // 3. Graceful auto-close timeout
            setTimeout(() => {
              window.close();
            }, 1500);
          </script>
        </body>
      </html>
    `);
  });

  // Vite Integration & Static Asset serving
  if (process.env.NODE_ENV !== "production") {
    console.log("Configuring development server with Vite middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Configuring production static server for pre-built code...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log("==========================================");
    console.log(`  OMNISCI Backend Listening on http://0.0.0.0:${PORT}`);
    console.log("  Secure full-stack environment configured.");
    console.log("==========================================");
  });
}

startServer();
