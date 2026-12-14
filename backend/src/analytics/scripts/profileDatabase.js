import "dotenv/config";
import mongoose from "mongoose";

async function main() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing. Run this from the backend folder with its existing .env file.");
  }

  await mongoose.connect(process.env.MONGO_URI);
  try {
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    console.log("MongoDB connected. Read-only database profile:\n");

    for (const { name } of collections.sort((a, b) => a.name.localeCompare(b.name))) {
      const count = await db.collection(name).countDocuments();
      console.log(`${name}: ${count} records`);
    }

    const users = db.collection("users");
    const byRoleStatus = await users.aggregate([
      { $group: { _id: { role: "$role", status: "$status" }, count: { $sum: 1 } } },
      { $sort: { "_id.role": 1, "_id.status": 1 } }
    ]).toArray();

    console.log("\nUser counts by role and status (no personal fields):");
    if (!byRoleStatus.length) console.log("No user records found.");
    for (const row of byRoleStatus) {
      console.log(`${row._id.role ?? "unknown"} / ${row._id.status ?? "unknown"}: ${row.count}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(`Database profile failed: ${error.message}`);
  process.exitCode = 1;
});
