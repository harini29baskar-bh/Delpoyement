import "dotenv/config";
import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const OUT = path.resolve(process.cwd(), "analytics-output");
const hashId = (value) => value == null ? "" : createHash("sha256").update(String(value)).digest("hex").slice(0, 16);
const iso = (value) => value ? new Date(value).toISOString() : "";
const csvCell = (value) => {
  const text = value == null ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
};
async function writeCsv(filename, rows, columns) {
  const lines = [columns.join(","), ...rows.map((row) => columns.map((key) => csvCell(row[key])).join(","))];
  await writeFile(path.join(OUT, filename), `${lines.join("\n")}\n`, "utf8");
}

async function main() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is missing. Run from the backend folder.");
  await mongoose.connect(process.env.MONGO_URI);
  try {
    const db = mongoose.connection.db;
    await mkdir(OUT, { recursive: true });

    // Export only fields needed for analysis. Never export names, emails, password hashes,
    // access tokens, reset tokens, note contents, or free-text access-request reasons.
    const usersRaw = await db.collection("users").find({}, {
      projection: { _id: 1, role: 1, status: 1, createdAt: 1, updatedAt: 1, leaderboardVisible: 1 }
    }).toArray();
    const userRows = usersRaw.map((u) => ({
      user_key: hashId(u._id), role: u.role ?? "unknown", status: u.status ?? "unknown",
      created_at: iso(u.createdAt), updated_at: iso(u.updatedAt),
      leaderboard_visible: u.leaderboardVisible ?? ""
    }));
    await writeCsv("users.csv", userRows, ["user_key", "role", "status", "created_at", "updated_at", "leaderboard_visible"]);

    const problemsRaw = await db.collection("problems").find({}, {
      projection: { _id: 1, phaseNumber: 1, difficulty: 1, topic: 1, pattern: 1, order: 1 }
    }).toArray();
    const problemRows = problemsRaw.map((p) => ({
      problem_key: hashId(p._id), phase_number: p.phaseNumber ?? "", difficulty: p.difficulty ?? "",
      topic: p.topic ?? "", pattern: p.pattern ?? "", problem_order: p.order ?? ""
    }));
    await writeCsv("problems.csv", problemRows, ["problem_key", "phase_number", "difficulty", "topic", "pattern", "problem_order"]);

    const progressRaw = await db.collection("progresses").find({}, {
      projection: { _id: 1, userId: 1, problemId: 1, completedAt: 1, createdAt: 1 }
    }).toArray();
    const progressRows = progressRaw.map((p) => ({
      progress_key: hashId(p._id), user_key: hashId(p.userId), problem_key: hashId(p.problemId),
      completed_at: iso(p.completedAt ?? p.createdAt)
    }));
    await writeCsv("progresses.csv", progressRows, ["progress_key", "user_key", "problem_key", "completed_at"]);

    const xpRaw = await db.collection("xptransactions").find({}, {
      projection: { _id: 1, userId: 1, problemId: 1, points: 1, reason: 1, createdAt: 1 }
    }).toArray();
    const xpRows = xpRaw.map((x) => ({
      transaction_key: hashId(x._id), user_key: hashId(x.userId), problem_key: hashId(x.problemId),
      points: x.points ?? 0, reason: x.reason ?? "", created_at: iso(x.createdAt)
    }));
    await writeCsv("xp_transactions.csv", xpRows, ["transaction_key", "user_key", "problem_key", "points", "reason", "created_at"]);

    const requestRaw = await db.collection("accessrequests").find({}, {
      projection: { _id: 1, status: 1, createdAt: 1, updatedAt: 1 }
    }).toArray();
    const requestRows = requestRaw.map((r) => ({
      request_key: hashId(r._id), status: r.status ?? "unknown",
      created_at: iso(r.createdAt), updated_at: iso(r.updatedAt)
    }));
    await writeCsv("access_requests.csv", requestRows, ["request_key", "status", "created_at", "updated_at"]);

    const phasesRaw = await db.collection("phases").find({}, {
      projection: { _id: 1, number: 1, title: 1, order: 1 }
    }).toArray();
    const phaseRows = phasesRaw.map((p) => ({
      phase_key: hashId(p._id), phase_number: p.number ?? "", phase_title: p.title ?? "", phase_order: p.order ?? ""
    }));
    await writeCsv("phases.csv", phaseRows, ["phase_key", "phase_number", "phase_title", "phase_order"]);

    const auditRaw = await db.collection("auditlogs").find({}, {
      projection: { _id: 1, actorId: 1, action: 1, createdAt: 1 }
    }).toArray();
    const auditRows = auditRaw.map((a) => ({
      audit_key: hashId(a._id), actor_key: hashId(a.actorId), action: a.action ?? "unknown", created_at: iso(a.createdAt)
    }));
    await writeCsv("audit_logs.csv", auditRows, ["audit_key", "actor_key", "action", "created_at"]);

    const summary = {
      exported_at: new Date().toISOString(),
      note: "Pseudonymized analytics extracts. Treat as private data; do not publish raw exports.",
      exported_rows: {
        users: userRows.length, problems: problemRows.length, progresses: progressRows.length,
        xp_transactions: xpRows.length, access_requests: requestRows.length, phases: phaseRows.length,
        audit_logs: auditRows.length
      }
    };
    await writeFile(path.join(OUT, "export_summary.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
    console.log(`Analytics exports created in: ${OUT}`);
    console.log(JSON.stringify(summary.exported_rows, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(`Analytics export failed: ${error.message}`);
  process.exitCode = 1;
});
